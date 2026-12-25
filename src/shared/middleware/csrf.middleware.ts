import { Injectable, NestMiddleware, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'crypto';
import { getCookieDomain } from '../utils/cookie-domain.util';

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const isProduction = process.env.NODE_ENV === 'production';

    // 1. Generate token if it doesn't exist in cookies
    let csrfToken = req.cookies?.['XSRF-TOKEN'] as string | undefined;
    if (!csrfToken) {
      csrfToken = randomBytes(32).toString('hex');
      res.cookie('XSRF-TOKEN', csrfToken, {
        httpOnly: false, // Must be accessible by frontend
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        path: '/',
        ...(getCookieDomain() ? { domain: getCookieDomain() } : {}),
      });
    }

    // 2. Validate token for state-changing requests
    const stateChangingMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];
    const excludedPaths = [
      '/api/auth/google',
      '/api/auth/login',
      '/api/auth/register',
      '/api/auth/email',
      '/api/auth/verify',
      '/api/auth/resend-code',
      '/api/maintenance/',
    ];

    // Skip CSRF check in development for easier Postman testing
    if (!isProduction) {
      return next();
    }

    if (
      stateChangingMethods.includes(req.method) &&
      !excludedPaths.some((path) => req.originalUrl.startsWith(path))
    ) {
      const headerToken = req.headers['x-csrf-token'] as string | undefined;

      if (!headerToken || headerToken !== csrfToken) {
        throw new ForbiddenException('Invalid or missing CSRF token');
      }
    }

    next();
  }
}
