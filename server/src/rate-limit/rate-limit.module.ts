import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { RateLimitService } from './rate-limit.service';
import { SecurityController } from './security.controller';

@Module({
  imports: [SequelizeModule.forFeature([User, Company]), JwtModule],
  controllers: [SecurityController],
  providers: [RateLimitService],
  exports: [RateLimitService],
})
export class RateLimitModule {}
