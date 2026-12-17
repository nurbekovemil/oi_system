import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  Request,
  Put,
  Query,
  ParseIntPipe,
  ForbiddenException,
} from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles-auth.decorator';
import { STAFF_ROLES, isStaff } from '../auth/access';
import { RemoveCompanyDto } from './dto/remove-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

// Управление компаниями — только сотрудники биржи (ADMIN, MODERATOR).
// Эмитент может открыть лишь карточку своей компании.
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Roles(...STAFF_ROLES)
  @Post()
  createCompany(@Body() createCompanyDto: CreateCompanyDto) {
    return this.companiesService.create(createCompanyDto);
  }

  // Сотрудник меняет любую компанию. Эмитент (старый клиент шлёт сюда
  // сохранение профиля) — только свою.
  @Put()
  updateCompany(@Request() req, @Body() updateCompanyDto: UpdateCompanyDto) {
    if (!isStaff(req.user)) {
      const companyId = req.user?.companyId;
      const id = (updateCompanyDto as any)?.id;
      if (!companyId || (id != null && Number(id) !== companyId)) {
        throw new ForbiddenException('Нет доступа');
      }
      return this.companiesService.updateCompany({ ...updateCompanyDto, id: companyId } as any);
    }
    return this.companiesService.updateCompany(updateCompanyDto, true);
  }

  // Своя компания из профиля: id берём из токена, а не из тела запроса
  @Put('profile')
  updateOwnCompany(@Request() req, @Body() body) {
    const companyId = req.user?.companyId;
    if (!companyId) {
      throw new ForbiddenException('Учётная запись не привязана к эмитенту');
    }
    return this.companiesService.updateCompany({ ...body, id: companyId });
  }

  @Roles(...STAFF_ROLES)
  @Get('/')
  getCompanies(@Query() query) {
    return this.companiesService.getCompanies(query);
  }

  @Roles(...STAFF_ROLES)
  @Get('/stats')
  stats() {
    return this.companiesService.stats();
  }

  @Get('/option')
  getCompaniesForOption() {
    return this.companiesService.getCompaniesForOption();
  }

  @Get('temp/:form_type')
  getTemplate(@Param('form_type') form_type: string) {
    return this.companiesService.getTemplate(form_type);
  }

  @Get(':id')
  findOne(@Request() req, @Param('id', ParseIntPipe) id: number) {
    if (!isStaff(req.user) && req.user.companyId !== id) {
      throw new ForbiddenException('Нет доступа');
    }
    return this.companiesService.findOne(id);
  }

  @Roles(...STAFF_ROLES)
  @Get(':id/oi-kse')
  getOiKseLinksByCompanyId(@Param('id', ParseIntPipe) id: number) {
    return this.companiesService.getOiKseLinksByCompanyId(id);
  }

  @Roles(...STAFF_ROLES)
  @Post(':id/oi-kse')
  createOiKseLinkByCompanyId(
    @Param('id', ParseIntPipe) id: number,
    @Body() body,
  ) {
    return this.companiesService.createOiKseLinkByCompanyId(id, body);
  }

  @Roles(...STAFF_ROLES)
  @Put(':id/oi-kse/:linkId')
  updateOiKseLinkByCompanyId(
    @Param('id', ParseIntPipe) id: number,
    @Param('linkId', ParseIntPipe) linkId: number,
    @Body() body,
  ) {
    return this.companiesService.updateOiKseLinkByCompanyId(id, linkId, body);
  }

  @Roles(...STAFF_ROLES)
  @Delete(':id/oi-kse/:linkId')
  removeOiKseLinkByCompanyId(
    @Param('id', ParseIntPipe) id: number,
    @Param('linkId', ParseIntPipe) linkId: number,
  ) {
    return this.companiesService.removeOiKseLinkByCompanyId(id, linkId);
  }

  @Roles(...STAFF_ROLES)
  @Post('/delete')
  deleteCompany(@Request() req, @Body() removeCompanyDto: RemoveCompanyDto) {
    const { userId } = req.user;
    return this.companiesService.deleteCompany({ ...removeCompanyDto, userId });
  }
}
