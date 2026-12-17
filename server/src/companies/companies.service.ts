import { UsersService } from './../users/users.service';
import { HttpException, HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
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
import { DataType } from 'sequelize-typescript';
import { ACCEPTED_STATUS_ID } from 'src/public/public.service';

export const PROFILE_STATUSES = ['active', 'inactive', 'suspended', 'liquidated'];
export const LISTING_CATEGORIES = ['A', 'B', 'C', 'temp_delisting', 'delisted'];
const STAFF_TEXT_FIELDS = [
  'industry', 'auditor', 'registrar', 'market_maker', 'profile_status',
];

// Листинг и ЦРИ не хранятся, а следуют из принятых отчётов компании:
// «Отчет листинговых компаний» — листинг, любые другие (2-1, существенные факты) — ЦРИ
export const LISTING_REPORT_TYPE_ID = 2;
const acceptedReportsOf = (typeCondition: string) =>
  `EXISTS(SELECT 1 FROM reports WHERE reports."companyId" = "Company"."id" AND reports."statusId" = ${ACCEPTED_STATUS_ID} AND reports."typeId" ${typeCondition})`;
const IS_LISTED_SQL = acceptedReportsOf(`= ${LISTING_REPORT_TYPE_ID}`);
const IS_CRI_SQL = acceptedReportsOf(`<> ${LISTING_REPORT_TYPE_ID}`);
const DERIVED_ATTRIBUTES: [any, string][] = [
  [Sequelize.literal(IS_LISTED_SQL), 'is_listed'],
  [Sequelize.literal(IS_CRI_SQL), 'is_cri'],
];

// Сортировка списка: ключ из запроса → выражение ORDER BY
const SORTABLE: Record<string, any> = {
  name: 'name',
  inn: 'inn',
  industry: 'industry',
  auditor: 'auditor',
  registrar: 'registrar',
  market_maker: 'market_maker',
  profile_status: 'profile_status',
  listing_category: 'listing_category',
  listing_date: 'listing_date',
  is_listed: Sequelize.literal('"is_listed"'),
  is_cri: Sequelize.literal('"is_cri"'),
  usersCount: Sequelize.literal('"usersCount"'),
  acceptedReportsCount: Sequelize.literal('"acceptedReportsCount"'),
};

@Injectable()
export class CompaniesService implements OnModuleInit {
  constructor(
    @InjectModel(Company) private companyRepository: typeof Company,
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Report) private reportRepository: typeof Report,
    @InjectModel(OiKse) private oiKseRepository: typeof OiKse,
    @InjectModel(CompanyTemplates)
    private companyTemplatesRepository: typeof CompanyTemplates,

    private UsersService: UsersService,
  ) {}

  // synchronize: true не добавляет колонки в существующую таблицу — добавляем сами
  async onModuleInit() {
    const qi = this.companyRepository.sequelize.getQueryInterface();
    const columns = await qi.describeTable('companies');
    const add = async (name: string, spec: any) => {
      if (!columns[name]) await qi.addColumn('companies', name, spec);
    };
    for (const name of ['industry', 'auditor', 'registrar', 'market_maker', 'profile_status', 'listing_category']) {
      await add(name, { type: DataType.STRING, allowNull: true });
    }
    await add('listing_date', { type: DataType.DATEONLY, allowNull: true });
    // Флажки ЦРИ и листинга теперь вычисляются из отчётов — убираем колонки,
    // если их успела создать прежняя версия
    for (const name of ['is_cri', 'is_listed']) {
      if (columns[name]) await qi.removeColumn('companies', name);
    }
  }

  // Поля, которые можно задать из формы (id и служебные поля — нельзя).
  // staff — сотрудник биржи: только он меняет категорию листинга, статус и участников рынка.
  private pickFields(dto: any, staff = false) {
    const fields = [
      'name', 'opforma', 'kod', 'inn', 'activity', 'phone_number',
      'email', 'address', 'director', 'position', 'accounting',
    ];
    if (staff) fields.push(...STAFF_TEXT_FIELDS);
    const data: any = {};
    for (const field of fields) {
      if (dto?.[field] !== undefined) {
        data[field] = String(dto[field] ?? '').trim().slice(0, 255);
      }
    }
    if (!staff) return data;

    if (data.profile_status !== undefined) {
      if (data.profile_status === '') data.profile_status = null;
      else if (!PROFILE_STATUSES.includes(data.profile_status)) {
        throw new HttpException('Некорректный статус профиля', HttpStatus.BAD_REQUEST);
      }
    }
    if (dto?.listing_date !== undefined) {
      const value = String(dto.listing_date ?? '').trim();
      if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new HttpException('Некорректная дата листинга', HttpStatus.BAD_REQUEST);
      }
      data.listing_date = value || null;
    }
    if (dto?.listing_category !== undefined) {
      const value = String(dto.listing_category ?? '').trim();
      if (value && !LISTING_CATEGORIES.includes(value)) {
        throw new HttpException('Некорректная категория листинга', HttpStatus.BAD_REQUEST);
      }
      data.listing_category = value || null;
    }
    return data;
  }

  async create(createCompanyDto: CreateCompanyDto) {
    const data = this.pickFields(createCompanyDto, true);
    if (!data.name) {
      throw new HttpException('Укажите название эмитента', HttpStatus.BAD_REQUEST);
    }
    try {
      const company = await this.companyRepository.create(data);
      return company;
    } catch (error) {
      throw new HttpException(
        'Произошла ошибка при создании эмитента',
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
    // ЦРИ и листинг — по принятым отчётам, как метки в таблице
    const [total, cri, listing, withoutUsers] = await Promise.all([
      count(),
      count(IS_CRI_SQL),
      count(IS_LISTED_SQL),
      count(
        `NOT EXISTS(SELECT 1 FROM users WHERE users."companyId" = "Company"."id")`,
      ),
    ]);
    return { total, cri, listing, withoutUsers };
  }

  async getCompanies({ page, limit, search, link, users, listing, cri, status, sort, order }) {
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
    // Листинг и ЦРИ — по принятым отчётам; категория — по полю компании
    if (listing === 'listed') and.push(Sequelize.literal(IS_LISTED_SQL));
    if (listing === 'not_listed') and.push(Sequelize.literal(`NOT ${IS_LISTED_SQL}`));
    if (LISTING_CATEGORIES.includes(listing)) and.push({ listing_category: listing });
    if (cri === 'yes') and.push(Sequelize.literal(IS_CRI_SQL));
    if (cri === 'no') and.push(Sequelize.literal(`NOT ${IS_CRI_SQL}`));
    if (PROFILE_STATUSES.includes(status)) and.push({ profile_status: status });
    const sortBy = SORTABLE[String(sort)] ?? 'name';
    const direction = String(order).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    // Пустые значения — в конце при любом направлении, затем по названию
    const orderBy: any[] = [[sortBy, `${direction} NULLS LAST`]];
    if (sortBy !== 'name') orderBy.push(['name', 'ASC']);
    const where: any = and.length ? { [Op.and]: and } : {};
    const companies = await this.companyRepository.findAndCountAll({
      where,
      attributes: [
        'id',
        'name',
        'activity',
        'inn',
        'industry',
        'auditor',
        'registrar',
        'market_maker',
        'profile_status',
        'position',
        ...DERIVED_ATTRIBUTES,
        'listing_category',
        'listing_date',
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
      order: orderBy,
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
        include: DERIVED_ATTRIBUTES,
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

  // staff — сотрудник биржи; эмитент меняет только контакты и руководство
  async updateCompany(updateCompanyDto: UpdateCompanyDto, staff = false) {
    const company = await this.companyRepository.findByPk(updateCompanyDto.id);
    if (!company) {
      throw new HttpException('Эмитент не найден', HttpStatus.NOT_FOUND);
    }

    const data = this.pickFields(updateCompanyDto, staff);
    if (data.name === '') {
      throw new HttpException('Укажите название эмитента', HttpStatus.BAD_REQUEST);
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
