import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';
import { User } from './entities/user.entity';
import { OAuth2Client } from 'google-auth-library';
import { EmailService } from '../email/email.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { OrganizationService } from '../organization/services/organization.service';

// JWT Payload interfaces
interface JwtPayload {
  sub: number;
  email: string;
  organizationSlug?: string | null;
  iat?: number;
  exp?: number;
}

interface RefreshTokenPayload {
  sub: number;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client;

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private jwtService: JwtService,
    private emailService: EmailService,
    private organizationService: OrganizationService,
  ) {
    this.googleClient = new OAuth2Client(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI || 'postmessage',
    );
  }

  // Helper to set HTTP-only cookie
  private setAuthCookie(res: Response, token: string) {
    res.cookie('accessToken', token, {
      httpOnly: true, // Cannot be accessed by JavaScript
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // CSRF protection
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/',
    });
  }

  // Helper to clear auth cookie
  private clearAuthCookie(res: Response) {
    res.clearCookie('accessToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
    });
  }

  // Generate tokens with refresh token
  private generateTokens(user: User, organizationSlug?: string) {
    const accessTokenPayload: JwtPayload = {
      sub: user.id,
      email: user.email,
      organizationSlug: organizationSlug || null,
    };

    const accessToken = this.jwtService.sign(accessTokenPayload, {
      expiresIn: '15m',
    });

    const refreshTokenPayload: RefreshTokenPayload = {
      sub: user.id,
      type: 'refresh',
    };

    const refreshToken = this.jwtService.sign(refreshTokenPayload, {
      expiresIn: '7d',
    });

    return { accessToken, refreshToken };
  }

  private async isUserPartOfOrganization(
    userId: number,
    organizationId: number,
  ): Promise<boolean> {
    const count = await this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.organizations', 'org')
      .where('user.id = :userId', { userId })
      .andWhere('org.id = :organizationId', { organizationId })
      .getCount();

    return count > 0;
  }

  private async findUserForAuth(email: string, needsOrganizations = false) {
    if (needsOrganizations) {
      return this.userRepository.findOne({
        where: { email },
        relations: ['organizations'],
      });
    }

    return this.userRepository.findOne({
      where: { email },
    });
  }

  generateVerificationCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 10; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  async emailAuth(email: string, slug?: string) {
    let user = await this.findUserForAuth(email, !!slug);

    if (!user) {
      user = this.userRepository.create({ email });
    }

    if (slug && user.id) {
      const organization =
        await this.organizationService.getOrganizationBySlug(slug);

      const isPartOfOrg = await this.isUserPartOfOrganization(
        user.id,
        organization.id,
      );

      if (!isPartOfOrg) {
        throw new UnauthorizedException(
          'User is not part of this organization',
        );
      }
    }

    const verificationCode = this.generateVerificationCode();
    const verificationCodeExpiry = new Date();
    verificationCodeExpiry.setMinutes(verificationCodeExpiry.getMinutes() + 15);

    user.verificationCode = verificationCode;
    user.verificationCodeExpiry = verificationCodeExpiry;

    await this.userRepository.save(user);
    await this.emailService.sendVerificationCode(email, verificationCode);

    return {
      message: 'Verification code sent to your email',
      email: email,
      slug: slug || null,
    };
  }

  async googleAuth(googleCode: string, slug?: string, res?: Response) {
    try {
      const { tokens } = await this.googleClient.getToken(googleCode);

      if (!tokens.id_token) {
        throw new UnauthorizedException('ID token not received from Google');
      }

      const ticket = await this.googleClient.verifyIdToken({
        idToken: tokens.id_token,
        audience: process.env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload) {
        throw new UnauthorizedException('Invalid Google token payload');
      }

      const { sub: googleId, email, name, picture } = payload;

      if (!email) {
        throw new UnauthorizedException('Email not provided by Google');
      }

      let user = await this.userRepository.findOne({
        where: [{ email }, { googleId }],
        relations: slug ? ['organizations'] : [],
      });

      if (!user) {
        user = this.userRepository.create({
          email,
          googleId,
          name: name || undefined,
          profilePicture: picture || undefined,
          isVerified: true,
        });
      } else {
        user.googleId = googleId;
        user.name = name || user.name;
        user.profilePicture = picture || user.profilePicture;
        user.isVerified = true;
      }

      if (slug) {
        const organization =
          await this.organizationService.getOrganizationBySlug(slug);

        if (!user.organizations && user.id) {
          const reloadedUser = await this.userRepository.findOne({
            where: { id: user.id },
            relations: ['organizations'],
          });

          if (reloadedUser) {
            user = reloadedUser;
          }
        }

        if (!user.organizations) {
          user.organizations = [];
        }

        const isAlreadyMember = user.organizations.some(
          (org) => org.id === organization.id,
        );

        if (!isAlreadyMember) {
          user.organizations.push(organization);
        }
      }

      await this.userRepository.save(user);

      const userOrganizations =
        slug && user.id
          ? await this.userRepository
              .createQueryBuilder('user')
              .leftJoinAndSelect('user.organizations', 'org')
              .where('user.id = :userId', { userId: user.id })
              .select(['user.id', 'org.id', 'org.name', 'org.slug'])
              .getOne()
          : null;

      const { accessToken, refreshToken } = this.generateTokens(user, slug);

      // Set HTTP-only cookie if response object provided
      if (res) {
        this.setAuthCookie(res, accessToken);
      }

      return {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          profilePicture: user.profilePicture,
          organizations: userOrganizations?.organizations || [],
        },
        organizationSlug: slug || null,
      };
    } catch (error) {
      console.error('Google auth error:', error);
      throw new UnauthorizedException('Invalid Google authorization code');
    }
  }

  async verifyCode(email: string, code: string, slug?: string, res?: Response) {
    const user = await this.findUserForAuth(email, !!slug);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.verificationCode || !user.verificationCodeExpiry) {
      throw new BadRequestException('No verification code found');
    }

    if (new Date() > user.verificationCodeExpiry) {
      throw new UnauthorizedException('Verification code expired');
    }

    if (user.verificationCode !== code) {
      throw new UnauthorizedException('Invalid verification code');
    }

    if (slug) {
      const organization =
        await this.organizationService.getOrganizationBySlug(slug);

      const isPartOfOrg = await this.isUserPartOfOrganization(
        user.id,
        organization.id,
      );

      if (!isPartOfOrg) {
        throw new UnauthorizedException(
          'User is not part of this organization',
        );
      }
    }

    user.isVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpiry = undefined;
    await this.userRepository.save(user);

    const userWithOrgs = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.organizations', 'org')
      .where('user.id = :userId', { userId: user.id })
      .select(['user.id', 'org.id', 'org.name', 'org.slug'])
      .getOne();

    const { accessToken, refreshToken } = this.generateTokens(user, slug);

    // Set HTTP-only cookie if response object provided
    if (res) {
      this.setAuthCookie(res, accessToken);
    }

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        organizations: userWithOrgs?.organizations || [],
      },
      organizationSlug: slug || null,
    };
  }

  async resendCode(email: string, slug?: string) {
    return this.emailAuth(email, slug);
  }

  async updateUser(userId: number, updateUserDto: UpdateUserDto) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingUser = await this.userRepository.findOne({
        where: { email: updateUserDto.email },
      });

      if (existingUser) {
        throw new ConflictException('Email already exists');
      }

      user.email = updateUserDto.email;
      user.isVerified = false;
    }

    if (updateUserDto.name !== undefined) {
      user.name = updateUserDto.name;
    }

    if (updateUserDto.profilePicture !== undefined) {
      user.profilePicture = updateUserDto.profilePicture;
    }

    await this.userRepository.save(user);

    const userWithOrgs = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.organizations', 'org')
      .where('user.id = :userId', { userId: user.id })
      .select(['user.id', 'org.id', 'org.name', 'org.slug'])
      .getOne();

    return {
      message: 'User updated successfully',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture,
        isVerified: user.isVerified,
        organizations: userWithOrgs?.organizations || [],
      },
    };
  }

  // NEW: Logout endpoint
  logout(res: Response) {
    this.clearAuthCookie(res);
    return { message: 'Logged out successfully' };
  }

  // NEW: Refresh token endpoint
  async refreshToken(refreshToken: string, res?: Response) {
    try {
      const payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken);

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await this.userRepository.findOne({
        where: { id: payload.sub },
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      const tokens = this.generateTokens(user);

      if (res) {
        this.setAuthCookie(res, tokens.accessToken);
      }

      return tokens;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async completeOnboarding(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Mark onboarding as complete
    user.onboardingCompleted = true;
    await this.userRepository.save(user);

    // Return updated user
    const userWithOrgs = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.organizations', 'org')
      .where('user.id = :userId', { userId: user.id })
      .select([
        'user.id',
        'user.email',
        'user.name',
        'user.profilePicture',
        'user.isVerified',
        'user.onboardingCompleted',
        'org.id',
        'org.name',
        'org.slug',
      ])
      .getOne();

    if (!userWithOrgs) {
      throw new UnauthorizedException('User not found after update');
    }

    return {
      message: 'Onboarding completed',
      user: {
        id: userWithOrgs.id,
        email: userWithOrgs.email,
        name: userWithOrgs.name,
        profilePicture: userWithOrgs.profilePicture,
        isVerified: userWithOrgs.isVerified,
        onboardingCompleted: userWithOrgs.onboardingCompleted,
        organizations: userWithOrgs.organizations || [],
      },
    };
  }
}
