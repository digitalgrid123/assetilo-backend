import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { CookieOptions, Response } from 'express';
import { User } from './entities/user.entity';
import { OAuth2Client } from 'google-auth-library';
import { EmailService } from '../email/email.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { OrganizationService } from '../organization/services/organization.service';
import {
  SiteMember,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import { Organization } from '../organization/entities/organization.entity';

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
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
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

  private setAuthCookie(
    res: Response,
    accessToken: string,
    refreshToken: string,
    onboardingCompleted?: boolean,
    isWelcomeCompleted?: boolean,
  ) {
    const isProduction = process.env.NODE_ENV === 'production';

    // Define base cookie options with proper typing
    const baseCookieOptions: CookieOptions = {
      httpOnly: true,
      secure: isProduction, // Must be true for HTTPS
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    };

    // For production, add domain for cross-subdomain access
    const cookieOptions: CookieOptions = isProduction
      ? {
          ...baseCookieOptions,
          domain: '.assetilo.com', // Leading dot for all subdomains
          sameSite: 'none', // Required for cross-domain
          secure: true, // Required for sameSite: 'none'
        }
      : baseCookieOptions;

    // Access token (15 minutes)
    res.cookie('accessToken', accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    // Refresh token (7 days)
    res.cookie('refreshToken', refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    // Onboarding cookie
    if (onboardingCompleted !== undefined) {
      res.cookie('_onboarding_complete', String(onboardingCompleted), {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    // Welcome cookie
    if (isWelcomeCompleted !== undefined) {
      res.cookie('_welcome_complete', String(isWelcomeCompleted), {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
  }

  private clearAuthCookie(res: Response) {
    res.clearCookie('accessToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    res.clearCookie('_onboarding_complete', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    res.clearCookie('_welcome_complete', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
  }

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

  private async getUserOrganizations(userId: number): Promise<Organization[]> {
    const createdOrgs = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.organizations', 'org')
      .where('user.id = :userId', { userId })
      .getOne();

    const siteMembers = await this.siteMemberRepository
      .createQueryBuilder('member')
      .leftJoinAndSelect('member.site', 'site')
      .leftJoinAndSelect('site.organization', 'org')
      .where('member.userId = :userId', { userId })
      .andWhere('member.status = :status', { status: InvitationStatus.ACTIVE })
      .distinct(true)
      .getMany();

    const orgMap = new Map<number, Organization>();

    if (createdOrgs?.organizations) {
      createdOrgs.organizations.forEach((org) => {
        orgMap.set(org.id, org);
      });
    }

    siteMembers.forEach((member) => {
      if (
        member.site?.organization &&
        !orgMap.has(member.site.organization.id)
      ) {
        orgMap.set(member.site.organization.id, member.site.organization);
      }
    });

    return Array.from(orgMap.values());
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
        relations: ['organizations'],
      });

      if (!user) {
        user = this.userRepository.create({
          email,
          googleId,
          name: name || undefined,
          profilePicture: picture || undefined,
          isVerified: true,
          isWelcomeCompleted: false,
          onboardingCompleted: false,
          organizations: [],
        });
      } else {
        user.googleId = googleId;
        user.name = name || user.name;
        user.profilePicture = picture || user.profilePicture;
        user.isVerified = true;

        if (!user.organizations) {
          user.organizations = [];
        }
      }

      if (slug) {
        const organization =
          await this.organizationService.getOrganizationBySlug(slug);

        const isAlreadyMember = user.organizations?.some(
          (org) => org.id === organization.id,
        );

        if (!isAlreadyMember) {
          if (!user.organizations) {
            user.organizations = [];
          }
          user.organizations.push(organization);
        }
      }

      await this.userRepository.save(user);

      const allOrganizations = await this.getUserOrganizations(user.id);

      const { accessToken, refreshToken } = this.generateTokens(user, slug);

      if (res) {
        this.setAuthCookie(
          res,
          accessToken,
          refreshToken,
          user.onboardingCompleted,
          user.isWelcomeCompleted,
        );
      }

      return {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          profilePicture: user.profilePicture,
          isVerified: user.isVerified,
          isWelcomeCompleted: user.isWelcomeCompleted,
          onboardingCompleted: user.onboardingCompleted,
          organizations: allOrganizations,
        },
        organizations: allOrganizations,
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

    const allOrganizations = await this.getUserOrganizations(user.id);

    const { accessToken, refreshToken } = this.generateTokens(user, slug);

    if (res) {
      this.setAuthCookie(
        res,
        accessToken,
        refreshToken,
        user.onboardingCompleted,
        user.isWelcomeCompleted,
      );
    }

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture,
        isVerified: user.isVerified,
        isWelcomeCompleted: user.isWelcomeCompleted,
        onboardingCompleted: user.onboardingCompleted,
        organizations: allOrganizations,
      },
      organizations: allOrganizations,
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

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'User updated successfully',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture,
        isVerified: user.isVerified,
        isWelcomeCompleted: user.isWelcomeCompleted,
        onboardingCompleted: user.onboardingCompleted,
        organizations: allOrganizations,
      },
    };
  }

  logout(res: Response) {
    this.clearAuthCookie(res);
    return { message: 'Logged out successfully' };
  }

  async refreshToken(refreshToken: string, res: Response) {
    let payload: RefreshTokenPayload;

    try {
      payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const { accessToken, refreshToken: newRefreshToken } =
      this.generateTokens(user);

    this.setAuthCookie(
      res,
      accessToken,
      newRefreshToken,
      user.onboardingCompleted,
      user.isWelcomeCompleted,
    );

    return { success: true };
  }

  async completeWelcome(userId: number, res?: Response) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    user.isWelcomeCompleted = true;
    await this.userRepository.save(user);

    if (res) {
      res.cookie('_welcome_complete', 'true', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/',
      });
    }

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'Welcome completed',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture,
        isVerified: user.isVerified,
        isWelcomeCompleted: user.isWelcomeCompleted,
        onboardingCompleted: user.onboardingCompleted,
        organizations: allOrganizations,
      },
    };
  }

  async completeOnboarding(userId: number, res?: Response) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    user.onboardingCompleted = true;
    await this.userRepository.save(user);

    if (res) {
      res.cookie('_onboarding_complete', 'true', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/',
      });
    }

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'Onboarding completed',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture,
        isVerified: user.isVerified,
        isWelcomeCompleted: user.isWelcomeCompleted,
        onboardingCompleted: user.onboardingCompleted,
        organizations: allOrganizations,
      },
    };
  }
}
