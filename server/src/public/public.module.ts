import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Company } from 'src/companies/entities/company.entity';
import { Report } from 'src/reports/entities/report.entity';
import { ReportTypes } from 'src/reports/entities/report-types.entity';
import { ReportGroups } from 'src/reports/entities/report-groups.entity';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  imports: [SequelizeModule.forFeature([Company, Report, ReportTypes, ReportGroups])],
  controllers: [PublicController],
  providers: [PublicService],
})
export class PublicModule {}
