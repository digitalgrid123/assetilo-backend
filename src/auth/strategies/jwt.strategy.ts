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

export interface JwtPayload {
  id: number;
  email: string;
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
      where: { id: payload.id },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.isVerified) {
      throw new UnauthorizedException('User email not verified');
    }

    return {
      id: payload.id,
      email: payload.email,
      organizationSlug: payload.organizationSlug,
    };
  }
}
