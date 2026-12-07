import {
  Controller,
  Delete,
  Get,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Roles } from 'src/auth/roles-auth.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { BotService, NOTIFY_ROLES } from './bot.service';

// Подключение уведомлений в Telegram из личного кабинета.
// JwtAuthGuard первым: на просроченный токен он отвечает 401, и клиент
// обновляет токен; RolesGuard ответил бы 403.
@Roles(...NOTIFY_ROLES)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('telegram')
export class BotController {
  constructor(private readonly botService: BotService) {}

  @Get('/me')
  getStatus(@Request() req) {
    return this.botService.getStatus(req.user.userId);
  }

  @Post('/link')
  createLink(@Request() req) {
    return this.botService.createLink(req.user.userId);
  }

  @Delete('/link')
  unlink(@Request() req) {
    return this.botService.unlink(req.user.userId);
  }

  @Post('/test')
  sendTest(@Request() req) {
    return this.botService.sendTest(req.user.userId);
  }
}
