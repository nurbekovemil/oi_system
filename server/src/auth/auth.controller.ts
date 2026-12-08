import { AuthService } from './auth.service';
import {
  Body,
  Controller,
  Post,
  Get,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response, Request, CookieOptions } from 'express';
import { LoginDto } from './dto/login.dto';
import { RutokenDto } from './dto/rutoken.dto';
import { EdsDto } from './dto/eds.dto';
import { LoginTokenDto } from './dto/login-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AllowPasswordChange } from './access';

const REFRESH_COOKIE = 'refreshToken';

// В продакшене (HTTPS) cookie передаётся только по защищённому соединению
const refreshCookieOptions = (): CookieOptions => ({
  maxAge: 30 * 24 * 60 * 60 * 1000,
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE === 'true',
});

@Controller('auth')
export class AuthController {
  constructor(private AuthService: AuthService) {}

  private setRefreshCookie(res: Response, refreshToken: string) {
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  }

  @Post('/login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.AuthService.login(dto);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }

  @Get('/logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refreshToken } = req.cookies;
    const data = await this.AuthService.logout(refreshToken);
    const { maxAge, ...clearOptions } = refreshCookieOptions();
    res.clearCookie(REFRESH_COOKIE, clearOptions);
    return data;
  }

  @Get('/refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refreshToken } = req.cookies;
    const data = await this.AuthService.refresh(refreshToken);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }

  // Смена своего пароля. Доступна и тогда, когда сессия ограничена требованием сменить пароль.
  @UseGuards(JwtAuthGuard)
  @AllowPasswordChange()
  @Put('/change-password')
  async changePassword(
    @Req() req,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.AuthService.changePassword(req.user, dto);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }

  @Post('/rutoken')
  async rutoken(
    @Body() dto: RutokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.AuthService.rutoken(dto);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }

  @Post('/token/challenge')
  createTokenChallenge() {
    return this.AuthService.createTokenChallenge();
  }

  @Post('/token/login')
  async loginToken(
    @Body() dto: LoginTokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.AuthService.loginToken(dto);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }

  @Post('/cloud-eds-pin')
  async cloudEdsSendPinCode(@Body() dto: EdsDto) {
    return this.AuthService.cloudEdsSendPinCode(dto);
  }

  @Post('/cloud-eds-confirm')
  async cloudEdsConfirmPinCode(
    @Body() dto: EdsDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.AuthService.cloudEdsConfirmPinCode(dto);
    this.setRefreshCookie(res, data.tokens.refreshToken);
    return data;
  }
}
