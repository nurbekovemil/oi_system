import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { CompaniesQuery, PublicService, ReportsQuery } from './public.service';

// Публичное API без авторизации. Отдаются только принятые отчёты (statusId = 4).
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  // GET /public/companies?page=1&limit=20&search=банк
  //   &listing=true|false   — есть принятые листинговые отчёты
  //   &cri=true|false       — есть принятые отчёты раскрытия информации (ЦРИ)
  //   &category=A|B|C|temp_delisting|delisted|excluded
  //   &sort=name|listing|cri|category|listing_date|reports_count|last_report
  //   &order=asc|desc       — по умолчанию: name, category — asc; остальные — desc
  //   &all=true             — все записи без пагинации (page и limit игнорируются)
  @Get('companies')
  getCompanies(@Query() query: CompaniesQuery) {
    return this.publicService.getCompanies(query);
  }

  // GET /public/companies/:id
  @Get('companies/:id')
  getCompany(@Param('id', ParseIntPipe) id: number) {
    return this.publicService.getCompany(id);
  }

  // file_url в отчётах — ссылка на файл Приложения 2-1 (Файл), у остальных null
  // GET /public/reports?page=1&limit=20&companyId=&typeId=&groupId=&dateFrom=2026-01-01&dateTo=2026-12-31
  @Get('reports')
  getReports(@Query() query: ReportsQuery) {
    return this.publicService.getReports(query);
  }

  // GET /public/reports/latest?limit=10&companyId=&groupId=
  @Get('reports/latest')
  getLatestReports(@Query() query) {
    return this.publicService.getLatestReports(query);
  }

  // GET /public/report-types
  @Get('report-types')
  getReportTypes() {
    return this.publicService.getReportTypes();
  }

  // GET /public/reports/:id — полный отчёт с содержимым
  @Get('reports/:id')
  getReport(@Param('id', ParseIntPipe) id: number) {
    return this.publicService.getReport(id);
  }
}
