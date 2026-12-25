import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  HttpException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'crypto';
import { randomBytes } from 'crypto';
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
import { CACHE_TTL } from '../shared/constants/app.constant';
import { getCookieDomain } from '../shared/utils/cookie-domain.util';

interface JwtPayload {
  id: number;
  email: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

interface RefreshTokenPayload {
  id: number;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

const CACHE_KEYS = {
  USER_ORGS: (userId: number) => `user:${userId}:organizations`,
  USER: (userId: number) => `user:${userId}`,
  USER_EMAIL: (email: string) => `user:email:${email}`,
  USER_GOOGLE: (googleId: string) => `user:google:${googleId}`,
  USER_ORG_CHECK: (userId: number, orgId: number) =>
    `user:${userId}:org:${orgId}`,
  JWT_SESSION: (userId: number) => `jwt:session:user:${userId}`,
};

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 10;
const CODE_EXPIRY_MINUTES = 15;

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private googleClient: OAuth2Client;
  private readonly googleClientId: string;
  private readonly googleConfigSummary: string;
  private googleSecretLength = 0;
  private readonly logger = new Logger(AuthService.name);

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
    // Trim: a stray space or newline pasted into the dashboard makes Google
    // answer invalid_client.
    this.googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const googleSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    this.googleSecretLength = googleSecret.length;
    this.googleClient = new OAuth2Client(
      this.googleClientId,
      googleSecret,
      process.env.GOOGLE_REDIRECT_URI?.trim() || 'postmessage',
    );
    this.googleConfigSummary =
      `clientId=${this.googleClientId || '(not set)'}, ` +
      `secret length=${googleSecret.length}` +
      (googleSecret && !googleSecret.startsWith('GOCSPX-')
        ? ' (does not start with GOCSPX-)'
        : '') +
      (googleSecret.length !== (process.env.GOOGLE_CLIENT_SECRET || '').length
        ? ' (whitespace was trimmed)'
        : '');
  }

  private getCookieOptions(): CookieOptions {
    const isProduction = process.env.NODE_ENV === 'production';
    const options: CookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    };
    const domain = getCookieDomain();
    if (domain) {
      options.domain = domain;
    }
    return options;
  }

  private setAuthCookie(
    res: Response,
    accessToken: string,
    refreshToken: string,
    onboardingCompleted?: boolean,
    isWelcomeCompleted?: boolean,
  ): void {
    const cookieOptions = this.getCookieOptions();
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

  private clearAuthCookie(res: Response): void {
    const cookieOptions = this.getCookieOptions();
    res.clearCookie('accessToken', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
    res.clearCookie('_onboarding_complete', cookieOptions);
    res.clearCookie('_welcome_complete', cookieOptions);
  }

  private generateTokens(user: User): {
    accessToken: string;
    refreshToken: string;
  } {
    const accessToken = this.jwtService.sign(
      {
        id: user.id,
        email: user.email,
        tokenVersion: user.tokenVersion,
      } satisfies Omit<JwtPayload, 'iat' | 'exp'>,
      { expiresIn: '15m' },
    );

    const refreshToken = this.jwtService.sign(
      {
        id: user.id,
        type: 'refresh',
        tokenVersion: user.tokenVersion,
      } satisfies Omit<
        RefreshTokenPayload & { tokenVersion: number },
        'iat' | 'exp'
      >,
      { expiresIn: '7d' },
    );

    return { accessToken, refreshToken };
  }

  generateVerificationCode(): string {
    const bytes = randomBytes(CODE_LENGTH);
    const chars: string[] = [];
    for (let i = 0; i < CODE_LENGTH; i++) {
      chars.push(CODE_CHARS[bytes[i] % CODE_CHARS.length]);
    }
    return chars.join('');
  }

  private async findUserForAuth(
    email: string,
    needsOrganizations = false,
    skipCache = false,
  ): Promise<User | null> {
    if (!skipCache) {
      const cacheKey = CACHE_KEYS.USER_EMAIL(email);
      const cached = await this.cacheService.get<User>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const user = await this.userRepository.findOne({
      where: { email },
      ...(needsOrganizations ? { relations: ['organizations'] } : {}),
    });

    if (user && !skipCache && !user.verificationCode) {
      await this.cacheService.set(
        CACHE_KEYS.USER_EMAIL(email),
        user,
        CACHE_TTL.MEDIUM,
      );
    }

    return user;
  }

  private async isUserPartOfOrganization(
    userId: number,
    organizationId: number,
  ): Promise<boolean> {
    const cacheKey = CACHE_KEYS.USER_ORG_CHECK(userId, organizationId);
    const cached = await this.cacheService.get<boolean>(cacheKey);
    if (cached !== null) return cached;

    const count = await this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.organizations', 'org')
      .where('user.id = :userId', { userId })
      .andWhere('org.id = :organizationId', { organizationId })
      .getCount();

    const result = count > 0;
    await this.cacheService.set(cacheKey, result, CACHE_TTL.SHORT);
    return result;
  }

  private async getUserOrganizations(userId: number): Promise<Organization[]> {
    const cacheKey = CACHE_KEYS.USER_ORGS(userId);
    const cached = await this.cacheService.get<Organization[]>(cacheKey);
    if (cached) return cached;

    const orgMap = new Map<number, Organization>();

    const createdOrgs = await this.organizationRepository.find({
      where: { createdBy: userId },
    });
    createdOrgs.forEach((org) => orgMap.set(org.id, org));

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
    await this.cacheService.set(cacheKey, organizations, 600);
    return organizations;
  }

  private async invalidateUserCaches(
    userId: number,
    email?: string,
    oldEmail?: string,
  ): Promise<void> {
    const promises: Promise<number | void>[] = [
      this.cacheService.del(CACHE_KEYS.USER(userId)),
      this.cacheService.del(CACHE_KEYS.USER_ORGS(userId)),
      this.cacheService.del(CACHE_KEYS.JWT_SESSION(userId)),
    ];

    if (email) {
      promises.push(this.cacheService.del(CACHE_KEYS.USER_EMAIL(email)));
    }
    if (oldEmail && oldEmail !== email) {
      promises.push(this.cacheService.del(CACHE_KEYS.USER_EMAIL(oldEmail)));
    }

    const results = await Promise.allSettled(promises);
    const failures = results
      .map((r, idx) =>
        r.status === 'rejected' ? { idx, reason: r.reason as unknown } : null,
      )
      .filter((f): f is { idx: number; reason: unknown } => f !== null);

    if (failures.length > 0) {
      const failureMsg = failures
        .map(
          (f) =>
            `Cache[${f.idx}]: ${f.reason instanceof Error ? f.reason.message : String(f.reason)}`,
        )
        .join(', ');
      this.logger.error(
        `⚠️ ${failures.length}/${promises.length} cache invalidations failed for user ${userId}: ${failureMsg}`,
      );
    }
  }

  private buildUserResponse(user: User, organizations: Organization[]) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      profilePicture: user.profilePicture,
      isVerified: user.isVerified,
      isWelcomeCompleted: user.isWelcomeCompleted,
      onboardingCompleted: user.onboardingCompleted,
      organizations,
    };
  }

  async emailAuth(email: string, slug?: string) {
    let user = await this.findUserForAuth(email, !!slug, true);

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
    verificationCodeExpiry.setMinutes(
      verificationCodeExpiry.getMinutes() + CODE_EXPIRY_MINUTES,
    );

    user.verificationCode = verificationCode;
    user.verificationCodeExpiry = verificationCodeExpiry;

    await this.userRepository.save(user);

    if (user.id) {
      await this.invalidateUserCaches(user.id, email);
    }

    await this.emailService.sendVerificationCode(email, verificationCode);

    return {
      message: 'Verification code sent to your email',
      email,
      slug: slug || null,
    };
  }

  onApplicationBootstrap(): void {
    // Background check so a bad Google ID/secret shows up in the logs at
    // startup instead of only when someone tries to sign in.
    void this.checkGoogleCredentials().then((r) => {
      const line = `Google OAuth check: ${r.verdict} (${this.googleConfigSummary}, redirect_uri=${r.redirectUri})`;
      if (r.ok) this.logger.log(line);
      else this.logger.error(`${line} - ${r.detail}`);
    });
  }

  /**
   * Asks Google to exchange a dummy code. With a valid client ID and secret
   * Google answers invalid_grant (bad code); invalid_client means the ID or
   * secret is wrong. Never returns the secret.
   */
  async checkGoogleCredentials(): Promise<{
    ok: boolean;
    verdict: string;
    detail: string;
    clientId: string;
    secretLength: number;
    redirectUri: string;
  }> {
    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI?.trim() ||
      (process.env.FRONTEND_URL
        ? `${process.env.FRONTEND_URL.replace(/\/+$/, '')}/auth/google/callback`
        : 'postmessage');
    const base = {
      clientId: this.googleClientId || '(not set)',
      secretLength: this.googleSecretLength,
      redirectUri,
    };
    if (!this.googleClientId || !this.googleSecretLength) {
      return {
        ...base,
        ok: false,
        verdict: 'NOT CONFIGURED',
        detail: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      };
    }
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: 'diagnostic-check',
          client_id: this.googleClientId,
          client_secret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
        signal: AbortSignal.timeout(10000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        error_description?: string;
      };
      const detail = `${data.error ?? res.status}: ${data.error_description ?? ''}`;
      if (data.error === 'invalid_grant') {
        return { ...base, ok: true, verdict: 'CREDENTIALS OK', detail };
      }
      if (data.error === 'invalid_client') {
        return {
          ...base,
          ok: false,
          verdict: /secret/i.test(data.error_description ?? '')
            ? 'CLIENT SECRET IS WRONG'
            : 'CLIENT ID IS WRONG',
          detail,
        };
      }
      if (data.error === 'redirect_uri_mismatch') {
        return {
          ...base,
          ok: false,
          verdict: 'REDIRECT URI NOT REGISTERED IN GOOGLE',
          detail,
        };
      }
      return { ...base, ok: false, verdict: 'UNEXPECTED ANSWER', detail };
    } catch (error) {
      return {
        ...base,
        ok: false,
        verdict: 'COULD NOT REACH GOOGLE',
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * A redirect URI sent by the frontend is used only if it is the
   * /auth/google/callback page of an allowed frontend origin.
   */
  private resolveGoogleRedirectUri(requested?: string): string | undefined {
    if (!requested) return undefined;
    let url: URL;
    try {
      url = new URL(requested);
    } catch {
      return undefined;
    }
    const origins = [
      process.env.FRONTEND_URL,
      ...(process.env.CORS_ORIGINS || '').split(','),
      ...(process.env.NODE_ENV === 'production'
        ? []
        : ['http://localhost:3000']),
    ]
      .map((o) => o?.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (
      url.pathname === '/auth/google/callback' &&
      origins.includes(url.origin)
    ) {
      return `${url.origin}${url.pathname}`;
    }
    this.logger.warn(
      `Google auth: ignoring redirectUri not in allowed origins: ${url.origin}${url.pathname}`,
    );
    return undefined;
  }

  async googleAuth(
    googleCode: string,
    slug?: string,
    res?: Response,
    requestedRedirectUri?: string,
  ) {
    const redirectUri =
      this.resolveGoogleRedirectUri(requestedRedirectUri) ??
      process.env.GOOGLE_REDIRECT_URI ??
      'postmessage';
    this.logger.log(
      `Google auth: exchanging code (redirect_uri=${redirectUri}, ${this.googleConfigSummary})`,
    );
    try {
      const { tokens } = await this.googleClient.getToken({
        code: googleCode,
        redirect_uri: redirectUri,
      });

      if (!tokens.id_token) {
        throw new UnauthorizedException('ID token not received from Google');
      }

      const ticket = await this.googleClient.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.googleClientId,
      });

      const payload = ticket.getPayload();
      if (!payload) {
        throw new UnauthorizedException('Invalid Google token payload');
      }

      const { sub: googleId, email, name, picture } = payload;

      if (!email) {
        throw new UnauthorizedException('Email not provided by Google');
      }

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

      user.googleId = googleId;
      if (!user.email) user.email = email;
      user.name = user.name || name || undefined;
      if (picture) user.profilePicture = picture;
      user.isVerified = true;

      if (!user.organizations) user.organizations = [];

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

      if (user.id) {
        await this.invalidateUserCaches(user.id, email);
        await this.cacheService.del(CACHE_KEYS.USER_GOOGLE(googleId));
      }

      const allOrganizations = await this.getUserOrganizations(user.id);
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
        user: this.buildUserResponse(user, allOrganizations),
        organizations: allOrganizations,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      const data = (
        error as {
          response?: { data?: { error?: string; error_description?: string } };
        }
      )?.response?.data;
      const reason = data?.error || 'unknown_error';
      this.logger.error(
        `Google auth failed: ${reason} - ${data?.error_description || (error instanceof Error ? error.message : String(error))} (redirect_uri=${redirectUri}, ${this.googleConfigSummary})`,
      );
      throw new UnauthorizedException(
        `Google sign-in failed (${reason}). Please try again.`,
      );
    }
  }

  async verifyCode(email: string, code: string, slug?: string, res?: Response) {
    const user = await this.findUserForAuth(email, !!slug, true);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.verificationCode || !user.verificationCodeExpiry) {
      throw new BadRequestException('No verification code found');
    }

    if (new Date() > user.verificationCodeExpiry) {
      throw new UnauthorizedException('Verification code expired');
    }

    const expectedBuf = Buffer.from(user.verificationCode, 'utf8');
    const providedBuf = Buffer.from(code, 'utf8');

    const codesMatch =
      expectedBuf.length === providedBuf.length &&
      timingSafeEqual(expectedBuf, providedBuf);

    if (!codesMatch) {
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
      user: this.buildUserResponse(user, allOrganizations),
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

    let oldEmail: string | undefined;
    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingUser = await this.userRepository.findOne({
        where: { email: updateUserDto.email },
      });
      if (existingUser) {
        throw new ConflictException('Email already exists');
      }
      oldEmail = user.email;
      user.email = updateUserDto.email;
      user.isVerified = false;
    }

    if (updateUserDto.name !== undefined) user.name = updateUserDto.name;
    if (updateUserDto.profilePicture !== undefined) {
      user.profilePicture = updateUserDto.profilePicture;
    }

    await this.userRepository.save(user);
    await this.invalidateUserCaches(user.id, user.email, oldEmail);

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'User updated successfully',
      user: this.buildUserResponse(user, allOrganizations),
    };
  }

  logout(res: Response, userId?: number) {
    // Clear all auth cookies using the same options as setAuthCookie
    this.clearAuthCookie(res);

    // Invalidate user caches if userId is provided
    if (userId) {
      this.invalidateUserCaches(userId).catch((err) => {
        this.logger.warn(
          `Failed to invalidate caches for user ${userId}:`,
          err,
        );
      });
    }

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  async logoutAllUsers(): Promise<{ message: string }> {
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ tokenVersion: () => 'tokenVersion + 1' })
      .execute();

    // Clear user cache for all users to force tokenVersion re-validation in JwtStrategy
    try {
      await this.cacheService.delPattern('user:*');
      this.logger.log('All user caches invalidated for global logout');
    } catch (err) {
      this.logger.error(
        'Failed to clear user caches during global logout:',
        err,
      );
    }

    return { message: 'All users have been logged out' };
  }

  async refreshToken(refreshToken: string, res: Response) {
    let payload: RefreshTokenPayload & { tokenVersion: number };

    try {
      payload = this.jwtService.verify<
        RefreshTokenPayload & { tokenVersion: number }
      >(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.id },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session expired');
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
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    user.isWelcomeCompleted = true;
    await this.userRepository.save(user);
    await this.invalidateUserCaches(user.id, user.email);

    if (res) {
      res.cookie('_welcome_complete', 'true', {
        ...this.getCookieOptions(),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'Welcome completed',
      user: this.buildUserResponse(user, allOrganizations),
    };
  }

  async completeOnboarding(userId: number, res?: Response) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    user.onboardingCompleted = true;
    await this.userRepository.save(user);
    await this.invalidateUserCaches(user.id, user.email);

    if (res) {
      res.cookie('_onboarding_complete', 'true', {
        ...this.getCookieOptions(),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }

    const allOrganizations = await this.getUserOrganizations(user.id);

    return {
      message: 'Onboarding completed',
      user: this.buildUserResponse(user, allOrganizations),
    };
  }
}
