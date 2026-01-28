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
import { CacheService } from '../cache/cache.service';

interface JwtPayload {
  sub: number;
  email: string;
  iat?: number;
  exp?: number;
}

interface RefreshTokenPayload {
  sub: number;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

// Cache key constants
const CACHE_KEYS = {
  USER_ORGS: (userId: number) => `user:${userId}:organizations`,
  USER: (userId: number) => `user:${userId}`,
  USER_EMAIL: (email: string) => `user:email:${email}`,
  USER_GOOGLE: (googleId: string) => `user:google:${googleId}`,
  USER_ORG_CHECK: (userId: number, orgId: number) =>
    `user:${userId}:org:${orgId}`,
  ORGANIZATION_SLUG: (slug: string) => `org:slug:${slug}`,
};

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
    private cacheService: CacheService,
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

    const baseCookieOptions: CookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    };

    const cookieOptions: CookieOptions = isProduction
      ? {
          ...baseCookieOptions,
          domain: '.assetilo.com',
          sameSite: 'none',
          secure: true,
        }
      : baseCookieOptions;

    res.cookie('accessToken', accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    if (onboardingCompleted !== undefined) {
      res.cookie('_onboarding_complete', String(onboardingCompleted), {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    if (isWelcomeCompleted !== undefined) {
      res.cookie('_welcome_complete', String(isWelcomeCompleted), {
        ...cookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
  }

  private clearAuthCookie(res: Response) {
    const isProduction = process.env.NODE_ENV === 'production';
    const cookieOptions: CookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    };

    if (isProduction) {
      cookieOptions.domain = '.assetilo.com';
    }

    res.clearCookie('accessToken', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
    res.clearCookie('_onboarding_complete', cookieOptions);
    res.clearCookie('_welcome_complete', cookieOptions);
  }

  private generateTokens(user: User) {
    const accessTokenPayload: JwtPayload = {
      sub: user.id,
      email: user.email,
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

  // ✅ OPTIMIZED: Cache user-org relationship (5 min TTL)
  private async isUserPartOfOrganization(
    userId: number,
    organizationId: number,
  ): Promise<boolean> {
    const cacheKey = CACHE_KEYS.USER_ORG_CHECK(userId, organizationId);

    // Check cache first
    const cached = await this.cacheService.get<boolean>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    const count = await this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.organizations', 'org')
      .where('user.id = :userId', { userId })
      .andWhere('org.id = :organizationId', { organizationId })
      .getCount();

    const result = count > 0;

    // Cache for 5 minutes
    await this.cacheService.set(cacheKey, result, 300);

    return result;
  }

  // ✅ OPTIMIZED: Cache user organizations (10 min TTL)
  private async getUserOrganizations(userId: number): Promise<Organization[]> {
    const cacheKey = CACHE_KEYS.USER_ORGS(userId);

    // Check cache first
    const cached = await this.cacheService.get<Organization[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const orgMap = new Map<number, Organization>();

    // STEP 1: Get organizations where user is creator
    const createdOrgs = await this.organizationRepository.find({
      where: { createdBy: userId },
    });

    createdOrgs.forEach((org) => {
      orgMap.set(org.id, org);
    });

    // STEP 2: Get ALL organizations through ACTIVE site membership
    const siteMembers = await this.siteMemberRepository
      .createQueryBuilder('member')
      .innerJoinAndSelect('member.site', 'site')
      .innerJoinAndSelect('site.organization', 'org')
      .where('member.userId = :userId', { userId })
      .andWhere('member.status = :status', { status: InvitationStatus.ACTIVE })
      .distinct(true)
      .getMany();

    siteMembers.forEach((member) => {
      if (member.site?.organization) {
        orgMap.set(member.site.organization.id, member.site.organization);
      }
    });

    const organizations = Array.from(orgMap.values());

    // Cache for 10 minutes
    await this.cacheService.set(cacheKey, organizations, 600);

    return organizations;
  }

  // ✅ OPTIMIZED: Cache user lookup by email
  private async findUserForAuth(
    email: string,
    needsOrganizations = false,
  ): Promise<User | null> {
    const cacheKey = CACHE_KEYS.USER_EMAIL(email);

    // Check cache first
    const cached = await this.cacheService.get<User>(cacheKey);
    if (cached) {
      return cached;
    }

    let user: User | null;
    if (needsOrganizations) {
      user = await this.userRepository.findOne({
        where: { email },
        relations: ['organizations'],
      });
    } else {
      user = await this.userRepository.findOne({
        where: { email },
      });
    }

    if (user) {
      // Cache for 15 minutes
      await this.cacheService.set(cacheKey, user, 900);
    }

    return user;
  }

  // ✅ OPTIMIZED: Invalidate related caches when user is updated
  private async invalidateUserCaches(
    userId: number,
    email?: string,
  ): Promise<void> {
    const promises = [
      this.cacheService.del(CACHE_KEYS.USER(userId)),
      this.cacheService.del(CACHE_KEYS.USER_ORGS(userId)),
    ];

    if (email) {
      promises.push(this.cacheService.del(CACHE_KEYS.USER_EMAIL(email)));
    }

    await Promise.all(promises);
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

    // Invalidate cache on user update
    if (user.id) {
      await this.invalidateUserCaches(user.id, email);
    }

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

      // ✅ OPTIMIZED: Check cache for Google ID first
      const cached = await this.cacheService.get<User>(
        CACHE_KEYS.USER_GOOGLE(googleId),
      );

      let user: User;
      if (cached) {
        user = cached;
      } else {
        const foundUser = await this.userRepository.findOne({
          where: { googleId },
          relations: ['organizations'],
        });

        if (foundUser) {
          user = foundUser;
        } else {
          const emailUser = await this.findUserForAuth(email, true);
          if (emailUser) {
            user = emailUser;
          } else {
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
          }
        }
      }

      // Update or preserve user data
      user.googleId = googleId;
      if (!user.email) {
        user.email = email;
      }
      user.name = user.name || name || undefined;
      if (picture) {
        user.profilePicture = picture;
      }
      user.isVerified = true;

      if (!user.organizations) {
        user.organizations = [];
      }

      if (slug) {
        const organization =
          await this.organizationService.getOrganizationBySlug(slug);

        const isAlreadyMember = user.organizations?.some(
          (org) => org.id === organization.id,
        );

        if (!isAlreadyMember) {
          user.organizations.push(organization);
        }
      }

      await this.userRepository.save(user);

      // Invalidate caches on update
      if (user.id) {
        await this.invalidateUserCaches(user.id, email);
        await this.cacheService.del(CACHE_KEYS.USER_GOOGLE(googleId));
      }

      const allOrganizations = await this.getUserOrganizations(user.id);

      // Cache Google user mapping
      await this.cacheService.set(CACHE_KEYS.USER_GOOGLE(googleId), user, 1800);

      const { accessToken, refreshToken } = this.generateTokens(user);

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

    // Invalidate cache
    await this.invalidateUserCaches(user.id, email);

    const allOrganizations = await this.getUserOrganizations(user.id);

    const { accessToken, refreshToken } = this.generateTokens(user);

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

    // Invalidate user caches
    await this.invalidateUserCaches(user.id, user.email);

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

    const allOrganizations = await this.getUserOrganizations(user.id);

    this.setAuthCookie(
      res,
      accessToken,
      newRefreshToken,
      user.onboardingCompleted,
      user.isWelcomeCompleted,
    );

    return {
      success: true,
      organizations: allOrganizations,
    };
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

    // Invalidate cache
    await this.invalidateUserCaches(user.id, user.email);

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

    // Invalidate cache
    await this.invalidateUserCaches(user.id, user.email);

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
