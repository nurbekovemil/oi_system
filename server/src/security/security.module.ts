import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { SecurityController } from './security.controller';

// Ограничение частоты запросов и блокировки по IP делает внешний nginx-прокси.
// Здесь остаются только учётки, заблокированные после неудачных входов.
@Module({
  imports: [SequelizeModule.forFeature([User, Company]), JwtModule],
  controllers: [SecurityController],
})
export class SecurityModule {}
