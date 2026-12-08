import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { AuditLog } from './entities/audit-log.entity';
import { AuditService } from './audit.service';
import { AuditController } from './audit.controller';
import { AuditMiddleware } from './audit.middleware';
import { RateLimitMiddleware } from 'src/rate-limit/rate-limit.middleware';
import { RateLimitModule } from 'src/rate-limit/rate-limit.module';

@Module({
  imports: [SequelizeModule.forFeature([AuditLog, User, Company]), JwtModule, RateLimitModule],
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Порядок важен: сначала лимит запросов (отклонённые потоком запросы не пишутся
    // в журнал по одному), затем журнал изменяющих запросов (GET/HEAD/OPTIONS он пропускает)
    consumer
      .apply(RateLimitMiddleware, AuditMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
