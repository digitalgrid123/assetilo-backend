import {
  Controller,
  Post,
  Body,
  Put,
  UseGuards,
  Request,
  Query,
  Res,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { EmailAuthDto, VerifyCodeDto } from './dto/auth.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { Response } from 'express';
import type { RequestWithUser } from './strategies/jwt.strategy';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('email')
  async emailAuth(
    @Body() emailAuthDto: EmailAuthDto,
    @Query('slug') slug?: string,
  ) {
    return this.authService.emailAuth(
      emailAuthDto.email,
      slug || emailAuthDto.slug,
    );
  }

  @Post('google')
  async googleAuth(
    @Body('googleCode') googleCode: string,
    @Query('slug') slug?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    return this.authService.googleAuth(googleCode, slug, res);
  }

  @Post('verify')
  async verifyCode(
    @Body() verifyCodeDto: VerifyCodeDto,
    @Query('slug') slug?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    return this.authService.verifyCode(
      verifyCodeDto.email,
      verifyCodeDto.code,
      slug || verifyCodeDto.slug,
      res,
    );
  }

  @Post('resend-code')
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

  // NEW: Logout endpoint
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    return this.authService.logout(res);
  }

  // NEW: Refresh token endpoint
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refreshToken(
    @Body('refreshToken') refreshToken: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    return this.authService.refreshToken(refreshToken, res);
  }

  @UseGuards(JwtAuthGuard)
  @Post('complete-onboarding')
  @HttpCode(HttpStatus.OK)
  async completeOnboarding(@Request() req: RequestWithUser) {
    return this.authService.completeOnboarding(req.user.id);
  }
}
