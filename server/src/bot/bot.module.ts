import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { User } from 'src/users/entities/user.entity';
import { Roles } from 'src/roles/entities/role.entity';
import { BotService } from './bot.service';
import { BotController } from './bot.controller';
import { TelegramSubscription } from './entities/telegram-subscription.entity';

@Module({
  imports: [
    SequelizeModule.forFeature([TelegramSubscription, User, Roles]),
    JwtModule,
  ],
  controllers: [BotController],
  providers: [BotService],
  exports: [BotService],
})
export class BotModule {}
