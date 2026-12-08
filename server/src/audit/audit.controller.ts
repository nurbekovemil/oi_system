import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesGuard } from 'src/auth/roles.guard';
import { Roles } from 'src/auth/roles-auth.decorator';
import { STAFF_ROLES } from 'src/auth/access';
import { AuditService } from './audit.service';

// Журнал действий доступен только сотрудникам биржи
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...STAFF_ROLES)
@Controller('audit')
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get('/summary')
  getSummary(@Query('days') days: string) {
    return this.auditService.summary(Number(days));
  }

  @Get('/:page/:limit')
  getLogs(@Param() param, @Query() query) {
    return this.auditService.findAll({ ...query, ...param });
  }
}
