import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import {
  ExtractJwt,
  JwtFromRequestFunction,
  Strategy,
  StrategyOptionsWithRequest,
} from 'passport-jwt';
import { Request } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { CacheService } from '../../cache/cache.service';
import { CACHE_TTL } from '../../shared/constants/app.constant';

export interface JwtPayload {
  id: number;
  email: string;
  tokenVersion: number;
  organizationSlug?: string | null;
  iat?: number;
  exp?: number;
}

export interface RequestWithUser extends Request {
  user: {
    id: number;
    email: string;
    organizationSlug?: string | null;
  };
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private cacheService: CacheService,
  ) {
    const cookieExtractor: JwtFromRequestFunction = (request: Request) => {
      return request?.cookies?.accessToken as string | null;
    };

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        cookieExtractor,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET!,
      passReqToCallback: true,
    } as StrategyOptionsWithRequest);
  }

  async validate(
    request: Request,
    payload: JwtPayload,
  ): Promise<{
    id: number;
    email: string;
    organizationSlug?: string | null;
  }> {
    const cacheKey = `user:${payload.id}`;
    let user = await this.cacheService.get<User>(cacheKey);

    if (!user) {
      user = await this.userRepository.findOne({
        where: { id: payload.id },
      });

      if (user) {
        await this.cacheService.set(cacheKey, user, CACHE_TTL.MEDIUM);
      }
    }

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.isVerified) {
      throw new UnauthorizedException('User email not verified');
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session expired');
    }

    const headerSlug = request.headers['x-organization-slug'] as
      | string
      | undefined;

    return {
      id: payload.id,
      email: payload.email,
      organizationSlug: headerSlug || payload.organizationSlug,
    };
  }
}
