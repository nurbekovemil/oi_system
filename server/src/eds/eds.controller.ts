import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { EdsService } from './eds.service';
import { SignLogService } from './sign-log.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Roles } from 'src/auth/roles-auth.decorator';
import { RolesGuard } from 'src/auth/roles.guard';

@Controller('eds')
export class EdsController {
  constructor(
    private readonly edsService: EdsService,
    private readonly signLogService: SignLogService,
  ) {}

  // Выполняет подпись и при ошибке пишет её в журнал, не меняя ответ клиенту.
  private async logged<T>(
    req,
    tokenKind: string,
    stage: string,
    body,
    action: () => Promise<T>,
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      // Детали проверки сертификата — в журнал действий (см. AuditMiddleware)
      if (error?.certCheck && req?.res?.locals) {
        req.res.locals.auditExtra = { 'Проверка сертификата': error.certCheck };
      }
      await this.signLogService.recordServer(req, tokenKind, stage, error, body);
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('/pin/send')
  sendPinCodeEmail(@Request() req) {
    return this.logged(req, 'cloud', 'pin-send', undefined, () =>
      this.edsService.sendPinCodeEmail(req.user),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/pin/confirm')
  confirmPinCode(
    @Body() body: { pin: number; reportId: number },
    @Request() req,
  ) {
    return this.logged(req, 'cloud', 'server', { reportId: body?.reportId }, () =>
      this.edsService.confirmPinCode(req.user, body),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/rutoken/sign')
  signRutoken(@Body() body, @Request() req) {
    return this.logged(req, 'rutoken', 'server', body, () =>
      this.edsService.signRutoken(req.user, body),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('/token/sign')
  signToken(@Body() body, @Request() req) {
    return this.logged(req, body?.tokenKind, 'server', body, () =>
      this.edsService.signToken(req.user, body),
    );
  }

  // Ошибки подписи, которые случились в браузере (плагин, токен, PIN).
  @UseGuards(JwtAuthGuard)
  @Post('/logs')
  logClientError(@Body() body, @Request() req) {
    return this.signLogService.recordClient(req, body);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'MODERATOR')
  @UseGuards(RolesGuard)
  @Get('/logs/stats')
  getLogStats(@Query() query) {
    return this.signLogService.stats(query);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'MODERATOR')
  @UseGuards(RolesGuard)
  @Get('/logs/:page/:limit')
  getLogs(@Param() param, @Query() query) {
    return this.signLogService.findAll({ ...query, ...param });
  }
}
