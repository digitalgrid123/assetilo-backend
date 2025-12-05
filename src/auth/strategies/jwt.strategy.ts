// auth/strategies/jwt.strategy.ts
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

// JWT Payload type
export interface JwtPayload {
  sub: number;
  email: string;
  organizationSlug?: string | null;
  iat?: number;
  exp?: number;
}

// Extend Express Request type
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
    } as StrategyOptionsWithRequest);
  }

  async validate(payload: JwtPayload): Promise<{
    id: number;
    email: string;
    organizationSlug?: string | null;
  }> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user) throw new UnauthorizedException('User not found');
    if (!user.isVerified)
      throw new UnauthorizedException('User email not verified');

    return {
      id: payload.sub,
      email: payload.email,
      organizationSlug: payload.organizationSlug,
    };
  }
}
