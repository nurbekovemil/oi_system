import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { User } from './users/entities/user.entity';
import { CompaniesModule } from './companies/companies.module';
import { ReportsModule } from './reports/reports.module';
import { TokenModule } from './token/token.module';
import { Report } from './reports/entities/report.entity';
import { Company } from './companies/entities/company.entity';
import { Token } from './token/entities/token.entity';
import { TokenChallenge } from './auth/entities/token-challenge.entity';
import { CompanyTemplates } from './companies/entities/company-templates.entity';
import { ReportTypes } from './reports/entities/report-types.entity';
import { ReportTemplates } from './reports/entities/report-templates.entity';
import { ReportStatus } from './reports/entities/report-status.entity';
import { ReportGroups } from './reports/entities/report-groups.entity';
import { FilesService } from './files/files.service';
import { FilesModule } from './files/files.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { RolesModule } from './roles/roles.module';
import { Roles } from './roles/entities/role.entity';
import { RoleUsers } from './roles/entities/role-users.entity';
import { EdsModule } from './eds/eds.module';
import { Eds } from './eds/entities/ed.entity';
import { EdsTypes } from './eds/entities/ed-types.entity';
import { SignLog } from './eds/entities/sign-log.entity';
import { ReceiptsModule } from './receipts/receipts.module';
import { Receipt } from './receipts/entities/receipt.entity';
import { OiKseModule } from './oi_kse/oi_kse.module';
import { OiKse } from './oi_kse/entities/oi_kse.entity';
import { RoleAllowedReports } from './roles/entities/role-allowed-reports.entity';
import { BotModule } from './bot/bot.module';
import { TelegramSubscription } from './bot/entities/telegram-subscription.entity';
import { SearchModule } from './search/search.module';
import { LoggingModule } from './logging/logging.module';
import { PublicModule } from './public/public.module';
import { AuditModule } from './audit/audit.module';
import { SecurityModule } from './security/security.module';
import { AuditLog } from './audit/entities/audit-log.entity';
@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: `.${process.env.NODE_ENV}.env`,
    }),
    SequelizeModule.forRoot({
      dialect: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME,
      models: [
        User,
        Report,
        ReportTemplates,
        ReportStatus,
        ReportTypes,
        ReportGroups,
        Company,
        CompanyTemplates,
        Token,
        TokenChallenge,
        Roles,
        RoleUsers,
        RoleAllowedReports,
        Eds,
        EdsTypes,
        SignLog,
        Receipt,
        OiKse,
        TelegramSubscription,
        AuditLog,
      ],
      autoLoadModels: true,
      timezone: '+06:00',
      synchronize: true,
    }),
    CompaniesModule,
    ReportsModule,
    UsersModule,
    AuthModule,
    TokenModule,
    FilesModule,
    RolesModule,
    EdsModule,
    ReceiptsModule,
    OiKseModule,
    BotModule,
    SearchModule,
    LoggingModule,
    PublicModule,
    AuditModule,
    SecurityModule,
  ],
  controllers: [],
  providers: [FilesService],
})
export class AppModule {}
