import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Sequelize, WhereOptions } from 'sequelize';
import { Company } from 'src/companies/entities/company.entity';
import { Report } from 'src/reports/entities/report.entity';
import { ReportTypes } from 'src/reports/entities/report-types.entity';
import { ReportGroups } from 'src/reports/entities/report-groups.entity';
import { fileReportUrlLiteral } from 'src/reports/utils/file-report';

import {
  ACCEPTED_STATUS_ID,
  IS_CRI_SQL,
  IS_LISTED_SQL,
  LISTING_CATEGORIES,
  LISTING_CATEGORY_RANK_SQL,
} from 'src/companies/company-disclosure';

// Публично отдаём только принятые отчёты.
export { ACCEPTED_STATUS_ID };

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

// inn у компаний заполнен ПИН первого подписанта (персональные данные) — наружу не отдаём.
const COMPANY_PUBLIC_ATTRS = [
  'id',
  'name',
  'opforma',
  'kod',
  'activity',
  'address',
  'phone_number',
  'email',
  'director',
  'accounting',
  'position',
  'industry',
  'auditor',
  'registrar',
  'market_maker',
  'profile_status',
  'listing_category',
  'listing_date',
];

// Листинг и ЦРИ — по принятым отчётам эмитента
const DISCLOSURE_ATTRS: [any, string][] = [
  [Sequelize.literal(IS_LISTED_SQL), 'is_listed'],
  [Sequelize.literal(IS_CRI_SQL), 'is_cri'],
];

// file_url — ссылка на файл Приложения 2-1, загруженного файлом; у остальных null
const REPORT_PUBLIC_ATTRS: any[] = [
  'id',
  'typeId',
  'companyId',
  'confirm_date',
  [fileReportUrlLiteral(), 'file_url'],
];

const ACCEPTED_COUNT_SQL = `(SELECT COUNT(*) FROM reports WHERE reports."companyId" = "Company"."id" AND reports."statusId" = ${ACCEPTED_STATUS_ID})::int`;
const LAST_ACCEPTED_SQL = `(SELECT MAX(confirm_date) FROM reports WHERE reports."companyId" = "Company"."id" AND reports."statusId" = ${ACCEPTED_STATUS_ID})`;

export interface ReportsQuery {
  page?: string;
  limit?: string;
  companyId?: string;
  typeId?: string;
  groupId?: string;
  dateFrom?: string;
  dateTo?: string;
}

function toInt(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1) {
    throw new HttpException(
      `Параметр ${name} должен быть положительным целым числом`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return num;
}

function toDate(value: unknown, name: string): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new HttpException(
      `Параметр ${name} должен быть датой (YYYY-MM-DD)`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return date;
}

function toBool(value: unknown, name: string): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const text = String(value).toLowerCase();
  if (['true', '1', 'yes'].includes(text)) return true;
  if (['false', '0', 'no'].includes(text)) return false;
  throw new HttpException(
    `Параметр ${name} должен быть true или false`,
    HttpStatus.BAD_REQUEST,
  );
}

function oneOf(value: unknown, name: string, allowed: string[]): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const text = String(value);
  if (!allowed.includes(text)) {
    throw new HttpException(
      `Параметр ${name} должен быть одним из: ${allowed.join(', ')}`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return text;
}

// Сортировка публичного списка: выражение и направление по умолчанию
const COMPANY_SORTS: Record<string, { by: any; order: 'ASC' | 'DESC' }> = {
  name: { by: 'name', order: 'ASC' },
  listing: { by: Sequelize.literal(IS_LISTED_SQL), order: 'DESC' },
  cri: { by: Sequelize.literal(IS_CRI_SQL), order: 'DESC' },
  category: { by: Sequelize.literal(LISTING_CATEGORY_RANK_SQL), order: 'ASC' },
  listing_date: { by: 'listing_date', order: 'DESC' },
  reports_count: { by: Sequelize.literal(ACCEPTED_COUNT_SQL), order: 'DESC' },
  last_report: { by: Sequelize.literal(LAST_ACCEPTED_SQL), order: 'DESC' },
};

export interface CompaniesQuery {
  page?: string;
  limit?: string;
  search?: string;
  listing?: string;
  cri?: string;
  category?: string;
  sort?: string;
  order?: string;
  all?: string;
}

function paging(query: { page?: string; limit?: string }) {
  const page = toInt(query.page, 'page') ?? 1;
  const limit = Math.min(toInt(query.limit, 'limit') ?? DEFAULT_LIMIT, MAX_LIMIT);
  return { page, limit, offset: (page - 1) * limit };
}

@Injectable()
export class PublicService {
  constructor(
    @InjectModel(Company) private companyRepository: typeof Company,
    @InjectModel(Report) private reportRepository: typeof Report,
    @InjectModel(ReportTypes) private reportTypesRepository: typeof ReportTypes,
    @InjectModel(ReportGroups) private reportGroupsRepository: typeof ReportGroups,
  ) {}

  private reportIncludes(groupId?: number) {
    return [
      {
        model: this.reportTypesRepository,
        attributes: ['id', 'title', 'groupId'],
        ...(groupId ? { where: { groupId } } : {}),
        include: [{ model: this.reportGroupsRepository, attributes: ['id', 'title'] }],
      },
      { model: this.companyRepository, attributes: ['id', 'name'] },
    ];
  }

  async getCompanies(query: CompaniesQuery) {
    const { page, limit, offset } = paging(query);
    // all=true — весь список одним ответом, page и limit не учитываются
    const all = toBool(query.all, 'all') === true;
    const search = String(query.search ?? '').trim();
    const listing = toBool(query.listing, 'listing');
    const cri = toBool(query.cri, 'cri');
    const category = oneOf(query.category, 'category', LISTING_CATEGORIES);
    const sortKey = oneOf(query.sort, 'sort', Object.keys(COMPANY_SORTS)) ?? 'name';
    const order = oneOf(query.order?.toLowerCase(), 'order', ['asc', 'desc']);

    const and: WhereOptions[] = [];
    if (search) and.push({ name: { [Op.iLike]: `%${search}%` } });
    if (listing !== undefined) {
      and.push(Sequelize.literal(listing ? IS_LISTED_SQL : `NOT ${IS_LISTED_SQL}`));
    }
    if (cri !== undefined) {
      and.push(Sequelize.literal(cri ? IS_CRI_SQL : `NOT ${IS_CRI_SQL}`));
    }
    if (category) and.push({ listing_category: category });

    const sort = COMPANY_SORTS[sortKey];
    const direction = order ? (order.toUpperCase() as 'ASC' | 'DESC') : sort.order;
    // Пустые значения — в конце, при равенстве — по названию
    const orderBy: any[] = [[sort.by, `${direction} NULLS LAST`]];
    if (sortKey !== 'name') orderBy.push(['name', 'ASC']);

    const { count, rows } = await this.companyRepository.findAndCountAll({
      where: and.length ? { [Op.and]: and } : {},
      attributes: [
        'id',
        'name',
        'opforma',
        'activity',
        'industry',
        'listing_category',
        'listing_date',
        ...DISCLOSURE_ATTRS,
        [Sequelize.literal(ACCEPTED_COUNT_SQL), 'reportsCount'],
        [Sequelize.literal(LAST_ACCEPTED_SQL), 'lastReportDate'],
      ],
      order: orderBy,
      ...(all ? {} : { limit, offset }),
    });
    if (all) return { page: 1, limit: count, total: count, items: rows };
    return { page, limit, total: count, items: rows };
  }

  async getCompany(id: number) {
    const company = await this.companyRepository.findByPk(id, {
      attributes: [
        ...COMPANY_PUBLIC_ATTRS,
        ...DISCLOSURE_ATTRS,
        [Sequelize.literal(ACCEPTED_COUNT_SQL), 'reportsCount'],
        [Sequelize.literal(LAST_ACCEPTED_SQL), 'lastReportDate'],
      ],
    });
    if (!company) {
      throw new HttpException('Эмитент не найден', HttpStatus.NOT_FOUND);
    }
    return company;
  }

  async getReports(query: ReportsQuery) {
    const { page, limit, offset } = paging(query);
    const companyId = toInt(query.companyId, 'companyId');
    const typeId = toInt(query.typeId, 'typeId');
    const groupId = toInt(query.groupId, 'groupId');
    const dateFrom = toDate(query.dateFrom, 'dateFrom');
    const dateTo = toDate(query.dateTo, 'dateTo');

    const where: any = { statusId: ACCEPTED_STATUS_ID };
    if (companyId) where.companyId = companyId;
    if (typeId) where.typeId = typeId;
    if (dateFrom || dateTo) {
      where.confirm_date = {};
      if (dateFrom) where.confirm_date[Op.gte] = dateFrom;
      if (dateTo) {
        // dateTo включительно — до конца дня
        const end = new Date(dateTo);
        end.setDate(end.getDate() + 1);
        where.confirm_date[Op.lt] = end;
      }
    }

    const { count, rows } = await this.reportRepository.findAndCountAll({
      where,
      attributes: [...REPORT_PUBLIC_ATTRS],
      include: this.reportIncludes(groupId),
      order: [
        ['confirm_date', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
      offset,
      distinct: true,
    });
    return { page, limit, total: count, items: rows };
  }

  async getLatestReports(query: { limit?: string; companyId?: string; groupId?: string }) {
    const limit = Math.min(toInt(query.limit, 'limit') ?? 10, MAX_LIMIT);
    const companyId = toInt(query.companyId, 'companyId');
    const groupId = toInt(query.groupId, 'groupId');
    const where: any = { statusId: ACCEPTED_STATUS_ID };
    if (companyId) where.companyId = companyId;
    return this.reportRepository.findAll({
      where,
      attributes: [...REPORT_PUBLIC_ATTRS],
      include: this.reportIncludes(groupId),
      order: [
        ['confirm_date', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
    });
  }

  async getReport(id: number) {
    const report = await this.reportRepository.findOne({
      where: { id, statusId: ACCEPTED_STATUS_ID },
      attributes: [...REPORT_PUBLIC_ATTRS, 'content'],
      include: this.reportIncludes(),
    });
    if (!report) {
      throw new HttpException('Отчёт не найден', HttpStatus.NOT_FOUND);
    }
    return report;
  }

  async getReportTypes() {
    return this.reportTypesRepository.findAll({
      attributes: ['id', 'title', 'groupId'],
      include: [{ model: this.reportGroupsRepository, attributes: ['id', 'title'] }],
      order: [['id', 'ASC']],
    });
  }
}
