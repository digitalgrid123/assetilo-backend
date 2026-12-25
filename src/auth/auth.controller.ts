import {
  Controller,
  Post,
  Get,
  Body,
  Put,
  UseGuards,
  Request,
  Query,
  Res,
  Req,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { EmailAuthDto, VerifyCodeDto } from './dto/auth.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Public } from './decorators/public.decorator';
import type { Response, Request as ExpressRequest } from 'express';
import type { RequestWithUser } from './strategies/jwt.strategy';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('email')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async emailAuth(
    @Body() emailAuthDto: EmailAuthDto,
    @Query('slug') slug?: string,
  ) {
    return this.authService.emailAuth(
      emailAuthDto.email,
      slug || emailAuthDto.slug,
    );
  }

  /** Safe diagnostics for Google sign-in (never shows the secret). */
  @Public()
  @Get('google/status')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  googleStatus() {
    return this.authService.checkGoogleCredentials();
  }

  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async googleAuth(
    @Body('googleCode') googleCode: string,
    @Res({ passthrough: true }) res: Response,
    @Query('slug') slug?: string,
    @Body('redirectUri') redirectUri?: string,
  ) {
    return this.authService.googleAuth(googleCode, slug, res, redirectUri);
  }

  @Post('verify')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async verifyCode(
    @Body() verifyCodeDto: VerifyCodeDto,
    @Res({ passthrough: true }) res: Response,
    @Query('slug') slug?: string,
  ) {
    return this.authService.verifyCode(
      verifyCodeDto.email,
      verifyCodeDto.code,
      slug || verifyCodeDto.slug,
      res,
    );
  }

  @Post('resend-code')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async resendCode(
    @Body() emailAuthDto: EmailAuthDto,
    @Query('slug') slug?: string,
  ) {
    return this.authService.resendCode(
      emailAuthDto.email,
      slug || emailAuthDto.slug,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Put('user/update')
  async updateUser(
    @Request() req: RequestWithUser,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.authService.updateUser(req.user.id, updateUserDto);
  }

  /**
   * Logout endpoint - clears all authentication cookies
   * Must match getCookieOptions() from AuthService for proper clearing
   * Made public to allow logout even when token is expired
   */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(
    @Res({ passthrough: true }) res: Response,
    @Request() req: ExpressRequest & { user?: { id: number } },
  ) {
    const userId = req.user?.id;
    return this.authService.logout(res, userId);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async refreshToken(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies['refreshToken'] as string | undefined;

    if (!refreshToken) {
      throw new UnauthorizedException('No refresh token provided');
    }

    return this.authService.refreshToken(refreshToken, res);
  }

  @UseGuards(JwtAuthGuard)
  @Post('complete-welcome')
  @HttpCode(HttpStatus.OK)
  async completeWelcome(
    @Request() req: RequestWithUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.completeWelcome(req.user.id, res);
  }

  @UseGuards(JwtAuthGuard)
  @Post('complete-onboarding')
  @HttpCode(HttpStatus.OK)
  async completeOnboarding(
    @Request() req: RequestWithUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.completeOnboarding(req.user.id, res);
  }
}
