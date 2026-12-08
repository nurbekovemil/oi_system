import { UsersService } from './../users/users.service';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { InjectModel } from '@nestjs/sequelize';
import { Company } from './entities/company.entity';
import { User } from 'src/users/entities/user.entity';
import { Op, Sequelize } from 'sequelize';
import { Report } from 'src/reports/entities/report.entity';
import { OiKse } from 'src/oi_kse/entities/oi_kse.entity';
import * as bcrypt from 'bcryptjs';
import { CompanyTemplates } from './entities/company-templates.entity';
import { BeforeSync } from 'sequelize-typescript';
import { ACCEPTED_STATUS_ID } from 'src/public/public.service';
@Injectable()
export class CompaniesService {
  constructor(
    @InjectModel(Company) private companyRepository: typeof Company,
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Report) private reportRepository: typeof Report,
    @InjectModel(OiKse) private oiKseRepository: typeof OiKse,
    @InjectModel(CompanyTemplates)
    private companyTemplatesRepository: typeof CompanyTemplates,

    private UsersService: UsersService,
  ) {}

  // Поля, которые можно задать из формы (id и служебные поля — нельзя)
  private pickFields(dto: any) {
    const fields = [
      'name', 'opforma', 'kod', 'inn', 'activity', 'phone_number',
      'email', 'address', 'director', 'position', 'accounting',
    ];
    const data: any = {};
    for (const field of fields) {
      if (dto?.[field] !== undefined) {
        data[field] = String(dto[field] ?? '').trim().slice(0, 255);
      }
    }
    return data;
  }

  async create(createCompanyDto: CreateCompanyDto) {
    const data = this.pickFields(createCompanyDto);
    if (!data.name) {
      throw new HttpException('Укажите название компании', HttpStatus.BAD_REQUEST);
    }
    try {
      const company = await this.companyRepository.create(data);
      return company;
    } catch (error) {
      throw new HttpException(
        'Произошла ошибка при содании компании',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // Счётчики над списком компаний
  async stats() {
    const count = (sql?: string) =>
      this.companyRepository.count(
        sql ? { where: Sequelize.literal(sql) as any } : {},
      );
    const [total, oi, listing, withoutUsers] = await Promise.all([
      count(),
      count(`EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'oi')`),
      count(`EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'listing')`),
      count(
        `NOT EXISTS(SELECT 1 FROM users WHERE users."companyId" = "Company"."id")`,
      ),
    ]);
    return { total, oi, listing, withoutUsers };
  }

  async getCompanies({ page, limit, search, link, users }) {
    page = Math.max(1, Number(page) || 1);
    limit = Math.min(100, Math.max(1, Number(limit) || 10));
    const offset = (page - 1) * limit;
    const and: any[] = [];
    const term = String(search ?? '').trim().slice(0, 100);
    if (term) {
      const like = { [Op.iLike]: `%${term}%` };
      and.push({ [Op.or]: [{ name: like }, { inn: like }] });
    }
    // Фильтры по связям с сайтом биржи и по наличию пользователей
    if (link === 'oi') and.push(Sequelize.literal(`EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'oi')`));
    if (link === 'listing') and.push(Sequelize.literal(`EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'listing')`));
    if (link === 'none') {
      and.push(
        Sequelize.literal(
          `NOT EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id")`,
        ),
      );
    }
    const hasUsers = `EXISTS(SELECT 1 FROM users WHERE users."companyId" = "Company"."id")`;
    if (users === 'with') and.push(Sequelize.literal(hasUsers));
    if (users === 'without') and.push(Sequelize.literal(`NOT ${hasUsers}`));
    const where: any = and.length ? { [Op.and]: and } : {};
    const companies = await this.companyRepository.findAndCountAll({
      where,
      attributes: [
        'id',
        'name',
        'activity',
        'inn',
        [
          Sequelize.literal(
            '(SELECT COUNT(*) FROM users WHERE users."companyId" = "Company"."id")',
          ),
          'usersCount',
        ],
        [
          Sequelize.literal(
            '(SELECT COUNT(*) FROM reports WHERE reports."companyId" = "Company"."id")',
          ),
          'reportsCount',
        ],
        [
          Sequelize.literal(
            `(SELECT COUNT(*) FROM reports WHERE reports."companyId" = "Company"."id" AND reports."statusId" = ${ACCEPTED_STATUS_ID})`,
          ),
          'acceptedReportsCount',
        ],
        [
          Sequelize.literal(
            `EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'oi')`,
          ),
          'hasOi',
        ],
        [
          Sequelize.literal(
            `EXISTS(SELECT 1 FROM oi_kse WHERE oi_kse."oi_company_id" = "Company"."id" AND oi_kse."type" = 'listing')`,
          ),
          'hasListing',
        ],
      ],
      order: [['name', 'asc']],
      limit,
      offset,
    });
    return companies;
  }

  async getCompaniesForOption() {
    const companies = await this.companyRepository.findAll({
      attributes: [
        ['id', 'value'],
        ['name', 'label'],
      ],
    });
    return companies;
  }

  async findOne(id: number) {
    const company = await this.companyRepository.findOne({
      where: {
        id,
      },
      attributes: {
        exclude: ['createdAt', 'updatedAt'],
      },
    });
    return company;
  }

  async getOiKseLinksByCompanyId(id: number) {
    return this.oiKseRepository.findAll({
      where: { oi_company_id: id },
      attributes: ['id', 'oi_company_id', 'kse_company_id', 'type'],
      order: [['type', 'asc']],
    });
  }

  async createOiKseLinkByCompanyId(
    companyId: number,
    data: { kse_company_id: number; type: string },
  ) {
    const { kse_company_id, type } = data;
    const typeValue = String(type || '').toLowerCase();
    if (!['oi', 'listing'].includes(typeValue)) {
      throw new HttpException('Некорректный тип связки', HttpStatus.BAD_REQUEST);
    }
    const exists = await this.oiKseRepository.findOne({
      where: { oi_company_id: companyId, type: typeValue },
    });
    if (exists) {
      throw new HttpException(
        'Связка с таким типом уже существует',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.oiKseRepository.create({
      oi_company_id: Number(companyId),
      kse_company_id: Number(kse_company_id),
      type: typeValue,
    } as any);
  }

  async updateOiKseLinkByCompanyId(
    companyId: number,
    linkId: number,
    data: { kse_company_id: number; type: string },
  ) {
    const link = await this.oiKseRepository.findOne({
      where: { id: linkId, oi_company_id: companyId },
    });
    if (!link) {
      throw new HttpException('Связка не найдена', HttpStatus.NOT_FOUND);
    }
    const typeValue = String(data.type || '').toLowerCase();
    if (!['oi', 'listing'].includes(typeValue)) {
      throw new HttpException('Некорректный тип связки', HttpStatus.BAD_REQUEST);
    }
    const duplicate = await this.oiKseRepository.findOne({
      where: {
        oi_company_id: companyId,
        type: typeValue,
        id: { [Op.ne]: linkId },
      },
    });
    if (duplicate) {
      throw new HttpException(
        'Связка с таким типом уже существует',
        HttpStatus.BAD_REQUEST,
      );
    }
    link.kse_company_id = Number(data.kse_company_id);
    link.type = typeValue;
    await link.save();
    return link;
  }

  async removeOiKseLinkByCompanyId(companyId: number, linkId: number) {
    const deleted = await this.oiKseRepository.destroy({
      where: { id: linkId, oi_company_id: companyId },
    });
    if (!deleted) {
      throw new HttpException('Связка не найдена', HttpStatus.NOT_FOUND);
    }
    return { success: true };
  }

  async getTemplate(form_type: string) {
    const temp = await this.companyTemplatesRepository.findOne({
      where: {
        form_type,
      },
    });
    return temp;
  }

  async updateCompany(updateCompanyDto: UpdateCompanyDto) {
    const company = await this.companyRepository.findByPk(updateCompanyDto.id);
    if (!company) {
      throw new HttpException('Компания не найден', HttpStatus.NOT_FOUND);
    }

    const data = this.pickFields(updateCompanyDto);
    if (data.name === '') {
      throw new HttpException('Укажите название компании', HttpStatus.BAD_REQUEST);
    }
    Object.assign(company, data);

    // Save the updated company in the database
    await company.save();
    return company;
  }

  async deleteCompany({ companyId, confirmPassword, userId }) {
    const user = await this.UsersService.getUserPasswordForCompare(userId);
    if (await bcrypt.compare(confirmPassword, user.password)) {
      const company = await this.companyRepository.destroy({
        where: { id: companyId },
      });
      return company;
    }
    throw new HttpException('Некорректный пароль!', HttpStatus.BAD_REQUEST);
  }

  async getCompanyByInn(inn: string){
    const company = await this.companyRepository.findOne({
      where: {
        inn
      }
    })
    return company
  }

  async getCompanyByInnLoose(inn: string) {
    const digits = String(inn || '').replace(/\D/g, '');
    if (!digits) return null;
    return this.companyRepository.findOne({
      where: {
        [Op.or]: [{ inn }, { inn: { [Op.iLike]: `%${digits}%` } }],
      },
    });
  }

  async createMockData() {
    const data = [];
    try {
      // return await this.companyRepository.bulkCreate(data);
      // const users = await this.userRepository.bulkCreate(data);
      return 'users';
    } catch (error) {
      throw new HttpException(error, HttpStatus.BAD_REQUEST);
    }
  }
}
