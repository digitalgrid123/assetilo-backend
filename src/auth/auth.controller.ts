import {
  Controller,
  Post,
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
import { AuthService } from './auth.service';
import { EmailAuthDto, VerifyCodeDto } from './dto/auth.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { Response, Request as ExpressRequest } from 'express';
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
    @Res({ passthrough: true }) res: Response,
    @Query('slug') slug?: string,
  ) {
    return this.authService.googleAuth(googleCode, slug, res);
  }

  @Post('verify')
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

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    return this.authService.logout(res);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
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
