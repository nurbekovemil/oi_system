import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  Delete,
  Put,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  Res,
  Query,
} from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
} from 'src/auth/jwt-auth.guard';
import { STAFF_ROLES } from 'src/auth/access';
import { UPLOAD_HARD_LIMIT_BYTES } from 'src/files/files.service';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from 'src/auth/roles-auth.decorator';
import { RolesGuard } from 'src/auth/roles.guard';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  createReport(@Request() req, @Body() createReportDto: CreateReportDto) {
    return this.reportsService.createReport(createReportDto, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Put()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1 },
    }),
  )
  updateReport(
    @Request() req,
    @Body() updateReportDto: UpdateReportDto,
    @UploadedFile() file,
  ) {
    return this.reportsService.updateReport(req.user, updateReportDto, file);
  }

  // «Приложение 2-1 (Файл)»: готовый PDF/Word, только для сотрудников биржи
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...STAFF_ROLES)
  @Post('/file-report')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1 },
    }),
  )
  createFileReport(@Request() req, @Body() body, @UploadedFile() file) {
    return this.reportsService.saveFileReport(req.user, body, file);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...STAFF_ROLES)
  @Put('/file-report/:id')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1 },
    }),
  )
  updateFileReport(
    @Request() req,
    @Param('id', ParseIntPipe) id: number,
    @Body() body,
    @UploadedFile() file,
  ) {
    return this.reportsService.saveFileReport(req.user, body, file, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/file/remove')
  removeReportFile(
    @Request() req,
    @Body() body: { reportId: number; name: string },
  ) {
    return this.reportsService.removeReportFile(req.user, body);
  }

  @UseGuards(JwtAuthGuard)
  @Put('/reject')
  rejectReport(@Request() req, @Body() data) {
    return this.reportsService.rejectReport(req.user, data);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/send')
  sendReport(@Request() req, @Body() body) {
    return this.reportsService.sendReport(req.user, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...STAFF_ROLES)
  @Put('/company')
  updateReportCompanyId(@Body() body) {
    return this.reportsService.updateReportCompanyId(body);
  }

  // Публичная ссылка: принятый документ виден всем, остальные — владельцу и бирже
  @UseGuards(OptionalJwtAuthGuard)
  @Get('/by/:id')
  getReportById(@Request() req, @Param('id') id: number) {
    return this.reportsService.getReportForView(req.user, id);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER', 'MODERATOR')
  @UseGuards(RolesGuard)
  @Get('/sort/:page/:limit')
  getReports(@Param() param: any, @Query() query: any, @Request() req) {
    return this.reportsService.getReports(req.user, { ...param, ...query });
  }

  @UseGuards(JwtAuthGuard)
  @Get('/sign-payload/:id')
  getSignPayload(@Request() req, @Param('id') id: number) {
    return this.reportsService.getSignPayload(req.user, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('/types')
  getReportTypes() {
    return this.reportsService.getReportTypes();
  }

  @UseGuards(JwtAuthGuard)
  @Get('/statuses')
  getReportStatuses() {
    return this.reportsService.getReportStatuses();
  }

  // @UseGuards(JwtAuthGuard)
  @Get('/types/:id')
  getReportTypeById(@Param('id') id: number) {
    return this.reportsService.getReportTypeById(id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('/old')
  getOldReports(@Request() req) {
    return this.reportsService.getOldReports(req.user);
  }

  // @UseGuards(JwtAuthGuard)
  @Get('/template/:tid')
  getReportTemplates(@Param('tid') tid: number) {
    return this.reportsService.getReportTemplate(tid);
  }

  @Get('static/:filename')
  getStaticFile(@Param('filename') filename: string, @Res() res: Response) {
    // Браузер не должен «угадывать» тип файла (защита от XSS через загрузки)
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filename, { root: './dist/static', dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  }

  @Get('static/user_guides/:filename')
  getStaticUserGuideFile(
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(
      filename,
      { root: './dist/static/user_guides', dotfiles: 'deny' },
      (err) => {
        if (err && !res.headersSent) res.status(404).end();
      },
    );
  }
  @UseGuards(JwtAuthGuard)
  @Get('group')
  getReportsByGroupType(@Query() query, @Request() req) {
    return this.reportsService.getReportsByGroupType(query, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/remove')
  removeReport(@Request() req, @Body() body) {
    return this.reportsService.removeReport(req.user, body);
  }

}
