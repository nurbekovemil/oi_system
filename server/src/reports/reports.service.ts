import { BotService } from './../bot/bot.service';
import { FilesService } from './../files/files.service';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ReportTypes } from './entities/report-types.entity';
import { ReportTemplates } from './entities/report-templates.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { Report } from './entities/report.entity';
import { ReportStatus } from './entities/report-status.entity';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';

import { Op, Sequelize } from 'sequelize';
import { ReportGroups } from './entities/report-groups.entity';
import { UpdateReportDto } from './dto/update-report.dto';
import { Eds } from 'src/eds/entities/ed.entity';
import sequelize from 'sequelize';
import { Receipt } from 'src/receipts/entities/receipt.entity';
import { RoleAllowedReports } from 'src/roles/entities/role-allowed-reports.entity';

import { isAdmin, isStaff } from 'src/auth/access';
import { isStoredFileName } from 'src/files/files.service';
import {
  assertFileReportExtension,
  FILE_REPORT_FIELDS,
  FILE_REPORT_LABEL,
  FILE_REPORT_TYPE_ID,
  isFileReport,
  isFileReportLiteral,
  parseFileReportFields,
  publicationDateOf,
} from './utils/file-report';

// Статусы документа (таблица report_status)
export const REPORT_STATUS = {
  DRAFT: 1,
  SENT: 2,
  REJECTED: 3,
  ACCEPTED: 4,
  SIGNED: 5,
};
const USER_EDITABLE_STATUSES = [REPORT_STATUS.DRAFT, REPORT_STATUS.REJECTED];
const REMOVABLE_STATUSES = [
  REPORT_STATUS.DRAFT,
  REPORT_STATUS.REJECTED,
  REPORT_STATUS.SIGNED,
];
// Имя поля документа, к которому прикрепляется файл
const FIELD_NAME_RE = /^[A-Za-z0-9_-]{1,100}$/;
const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'];

@Injectable()
export class ReportsService {
  private oi_old: Sequelize;
  constructor(
    @InjectModel(Report) private reportRepository: typeof Report,
    @InjectModel(ReportGroups)
    private reportGroupsRepository: typeof ReportGroups,
    @InjectModel(ReportTypes) private reportTypesRepository: typeof ReportTypes,
    @InjectModel(ReportStatus)
    private reportStatusRepository: typeof ReportStatus,
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Company) private companyRepository: typeof Company,
    @InjectModel(ReportTemplates)
    private reportTemplatesRepository: typeof ReportTemplates,
    @InjectModel(Eds)
    private edsRepository: typeof Eds,
    @InjectModel(Receipt) private receiptRepository: typeof Receipt,
    @InjectModel(RoleAllowedReports)
    private roleAllowedReportsRepository: typeof RoleAllowedReports,

    private filesService: FilesService,
    private botService: BotService,
  ) {
    this.oi_old = new Sequelize({
      dialect: 'postgres',
      host: process.env.DB_OLD_HOST,
      port: Number(process.env.DB_OLD_PORT),
      username: process.env.DB_OLD_USER,
      password: process.env.DB_OLD_PASS,
      database: process.env.DB_OLD_NAME,
    });
  }

  // get old company reports from old oi system
  async getOldReports({userId, roles}) {
    // const queryString = `
    // SELECT 
    // tbldocuments.id, 
    // CASE
    // WHEN tbldocuments.typedoc = 'Создать отчет' THEN concat('Листинговый отчет', ' ', tbldocuments.kvartal) else tbldocuments.typedoc
    // END,
    // case
    // when tbldocuments.typedoc = 'Создать отчет' then 1
    // when tbldocuments.typedoc = 'Квартальный отчет (Приложение 2-1)' or tbldocuments.typedoc = 'Годовой отчет (Приложение 2-1)' then 2
    // else 3
    // end type,
    // date(tbldocuments.datesend) as datesend, 
    // date(tbldocuments.confirmdate) as confirmdate, 
    // tbldocuments.linkkse, 
    // tbldocuments.kvartal, 
    // tbldocuments.ref,
    // (SELECT name FROM tblcompany WHERE kod = tbldocuments.sender) AS company_name
    // FROM tbldocuments, users, tblcompany
    // WHERE users.idcompany = tblcompany.id AND (tbldocuments.sender = tblcompany.kod OR
    // tbldocuments.reciver = tblcompany.kod OR (tblcompany.kod = 'fin' AND tbldocuments.status = 3))
    // AND users.id = ${userId}  AND tbldocuments.docslayoutid!=28 and tbldocuments.typedoc <> 'Существенный факт (Договор о раскрытии информации)'
    // ORDER BY datesend DESC,createdate DESC
    // `;
    const isAdmin = roles.some((role) =>
      ['ADMIN','MODERATOR'].includes(role.title),
    );

    const queryString = `
    SELECT 
    tbldocuments.id, 
    CASE
    WHEN tbldocuments.typedoc = 'Создать отчет' THEN concat('Листинговый отчет', ' ', tbldocuments.kvartal) else tbldocuments.typedoc
    END,
    case
    when tbldocuments.typedoc = 'Создать отчет' then 1
    when tbldocuments.typedoc = 'Квартальный отчет (Приложение 2-1)' or tbldocuments.typedoc = 'Годовой отчет (Приложение 2-1)' then 2
    else 3
    end type,
    date(tbldocuments.datesend) as datesend, 
    date(tbldocuments.confirmdate) as confirmdate, 
    tbldocuments.linkkse, 
    tbldocuments.kvartal, 
    tbldocuments.ref,
    CASE
    WHEN tbldocuments.typedoc = 'Создать отчет' THEN tbldocuments.doc else null
    END AS doc,
    (SELECT name FROM tblcompany WHERE kod = tbldocuments.sender) AS company_name
    FROM tbldocuments, users, tblcompany
	  WHERE users.idcompany = tblcompany.id AND (tbldocuments.sender = tblcompany.kod OR tbldocuments.reciver = tblcompany.kod)
    ${isAdmin ? `` : `AND users.id = :userId`}
    AND tbldocuments.docslayoutid!=28 and tbldocuments.typedoc <> 'Существенный факт (Договор о раскрытии информации)' and tbldocuments.status = 3
    ORDER BY datesend DESC,createdate DESC
    `
    // userId передаём параметром, а не подставляем в текст запроса (защита от SQL-инъекций)
    const [result] = await this.oi_old.query(queryString, {
      replacements: isAdmin ? {} : { userId },
    });
    return result;
  }

  // ---------- Проверка доступа к документу ----------

  // Документ компании пользователя (для сотрудников биржи — любой). Иначе 403/404.
  async getReportForUser(user, reportId: unknown) {
    const id = Number(reportId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpException('Некорректный номер документа', HttpStatus.BAD_REQUEST);
    }
    const report = await this.reportRepository.findByPk(id);
    if (!report) {
      throw new HttpException('Документ не найден', HttpStatus.NOT_FOUND);
    }
    if (!isStaff(user) && report.companyId !== user?.companyId) {
      throw new ForbiddenException('Нет доступа к документу');
    }
    return report;
  }

  assertStatus(report: Report, allowed: number[], message: string) {
    if (!allowed.includes(Number(report.statusId))) {
      throw new HttpException(message, HttpStatus.BAD_REQUEST);
    }
  }

  // Эмитент редактирует только черновик или отклонённый документ.
  // Сотрудник биржи может поправить документ в любом статусе.
  assertEditable(user, report: Report) {
    if (isStaff(user)) return;
    this.assertStatus(
      report,
      USER_EDITABLE_STATUSES,
      'Документ в текущем статусе нельзя изменить',
    );
  }

  async createReport(createReportDto: CreateReportDto, user) {
    const typeId = Number(createReportDto?.typeId);
    if (!Number.isInteger(typeId) || !(await this.reportTypesRepository.findByPk(typeId))) {
      throw new HttpException('Неизвестный тип документа', HttpStatus.BAD_REQUEST);
    }
    // Статус задаёт сервер: эмитент создаёт черновик, сотрудник биржи — сразу отправленный документ
    const report = await this.reportRepository.create({
      typeId,
      userId: user.userId,
      companyId: user.companyId,
      statusId: isStaff(user) ? REPORT_STATUS.SENT : REPORT_STATUS.DRAFT,
    } as any);
    return report.id;
  }

  // «Приложение 2-1 (Файл)»: создание (без reportId) или изменение.
  // Документ сразу «отправлен», публикуется после подписи сотрудника биржи.
  // Доступ только ADMIN и MODERATOR — проверяется на маршруте.
  async saveFileReport(user, body, file, reportId?: number) {
    const existing = reportId
      ? await this.getReportForUser(user, reportId)
      : null;
    if (existing && !isFileReport(existing)) {
      throw new HttpException(
        'Это не файловый отчёт',
        HttpStatus.BAD_REQUEST,
      );
    }
    const { companyId, fields } = parseFileReportFields(body);
    if (!(await this.companyRepository.findByPk(companyId))) {
      throw new HttpException('Эмитент не найден', HttpStatus.BAD_REQUEST);
    }
    if (!file && !existing) {
      throw new HttpException('Прикрепите файл', HttpStatus.BAD_REQUEST);
    }

    let report_file = (existing?.content as any)?.report_file;
    const oldFiles = file ? [...this.attachedFiles(existing?.content).keys()] : [];
    if (file) {
      assertFileReportExtension(file);
      const { name, mimetype } = await this.filesService.createFile(file);
      report_file = [
        { name, label: FILE_REPORT_LABEL, url: this.fileUrl(name), mimetype },
      ];
    }
    const content = { ...fields, report_file };

    let id: number;
    try {
      if (existing) {
        existing.companyId = companyId;
        existing.content = content;
        existing.send_date = publicationDateOf(existing);
        if (Number(existing.statusId) === REPORT_STATUS.ACCEPTED) {
          existing.confirm_date = publicationDateOf(existing);
        }
        await existing.save();
        id = existing.id;
      } else {
        const report = await this.reportRepository.create({
          typeId: FILE_REPORT_TYPE_ID,
          userId: user.userId,
          companyId,
          statusId: REPORT_STATUS.SENT,
          // Дата отправки совпадает с выбранной датой публикации
          send_date: publicationDateOf({ content }),
          content,
        } as any);
        id = report.id;
      }
    } catch (error) {
      // Запись не удалась — новый файл никому не принадлежит
      if (file) await this.filesService.removeFile({ name: report_file[0].name });
      throw error;
    }
    for (const name of oldFiles) {
      await this.filesService.removeFile({ name });
    }
    return { id };
  }

  // Файловый отчёт меняется только через saveFileReport
  private assertNotFileReport(report: Report) {
    if (isFileReport(report)) {
      throw new HttpException(
        'Файловый отчёт изменяется через форму «Приложение 2-1 (Файл)»',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async updateReportCompanyId({ reportId, companyId }) {
    const report = await this.reportRepository.findByPk(reportId);
    if (!report) {
      throw new HttpException('Документ не найден', HttpStatus.NOT_FOUND);
    }
    if (!(await this.companyRepository.findByPk(companyId))) {
      throw new HttpException('Эмитент не найден', HttpStatus.BAD_REQUEST);
    }
    report.companyId = companyId;
    await report.save();
    return report.id;
  }

  mergeObjects(obj1, obj2) {
    let mergedObj = { ...obj1 };
    for (const key in obj2) {
      if (FORBIDDEN_KEYS.includes(key)) continue;
      if (obj2[key] == 'deleted') {
        delete mergedObj[key];
        continue;
      }
      if (Array.isArray(obj2[key])) {
        // If obj2[key] is an array, replace obj1[key] with obj2[key]
        mergedObj[key] = obj2[key];
      } else if (typeof obj2[key] === 'object' && !Array.isArray(obj2[key])) {
        // If obj2[key] is an object, replace obj1[key] with obj2[key]
        mergedObj[key] = { ...mergedObj[key], ...obj2[key] };
      } else {
        // For all other cases, replace obj1[key] with obj2[key]
        mergedObj[key] = obj2[key];
      }
    }
    return mergedObj;
  }

  private parseContent(content: unknown) {
    let value = content;
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch {
        throw new HttpException('Некорректные данные документа', HttpStatus.BAD_REQUEST);
      }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new HttpException('Некорректные данные документа', HttpStatus.BAD_REQUEST);
    }
    return value as Record<string, any>;
  }

  async updateReport(user, updateReportDto: UpdateReportDto, file: any) {
    const reportId = Number(updateReportDto?.reportId);
    // Права проверяем до записи файла на диск
    const existing = await this.getReportForUser(user, reportId);
    this.assertEditable(user, existing);
    this.assertNotFileReport(existing);
    const content = this.parseContent(updateReportDto?.content);
    if (
      FILE_REPORT_FIELDS.some((key) => key in content || content.field === key)
    ) {
      throw new HttpException('Недопустимое поле документа', HttpStatus.BAD_REQUEST);
    }

    // Файл сохраняем до транзакции, чтобы не держать блокировку строки во время записи на диск
    let patch;
    if (file) {
      const { field, label } = content;
      if (typeof field !== 'string' || !FIELD_NAME_RE.test(field)) {
        throw new HttpException('Некорректное поле для файла', HttpStatus.BAD_REQUEST);
      }
      const { name, mimetype } = await this.filesService.createFile(file);
      patch = {
        [field]: [
          {
            name,
            label: String(label ?? '').slice(0, 500),
            url: this.fileUrl(name),
            mimetype,
          },
        ],
      };
    } else {
      patch = content;
    }

    // Чтение-слияние-запись в одной транзакции с блокировкой строки (SELECT ... FOR UPDATE):
    // параллельные запросы к одному отчёту выполняются по очереди и не затирают изменения друг друга
    return this.reportRepository.sequelize.transaction(async (transaction) => {
      const report = await this.reportRepository.findByPk(reportId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!report) {
        throw new HttpException('Документ не найден', HttpStatus.NOT_FOUND);
      }
      // Статус мог измениться, пока шла загрузка файла
      this.assertEditable(user, report);
      if (!file) {
        patch = this.sanitizeFileEntries(patch, report.content);
      }
      report.content = this.mergeObjects(report.content, patch);
      await report.save({ transaction });
      return report;
    });
  }

  private fileUrl(name: string) {
    return `${process.env.SERVER_FILE_URL}/reports/static/${name}`;
  }

  // Имена файлов, уже прикреплённых к документу
  private attachedFiles(content): Map<string, any> {
    const files = new Map<string, any>();
    for (const value of Object.values(content ?? {})) {
      if (!Array.isArray(value)) continue;
      for (const item of value) {
        if (item && typeof item === 'object' && typeof item.name === 'string' && item.name) {
          files.set(item.name, item);
        }
      }
    }
    return files;
  }

  // Через обычное сохранение полей нельзя подложить ссылку на чужой файл
  // или произвольный URL: файловые записи оставляем только для файлов,
  // которые уже прикреплены к этому документу, а URL строим сами.
  private sanitizeFileEntries(patch: Record<string, any>, currentContent) {
    const attached = this.attachedFiles(currentContent);
    const result = { ...patch };
    for (const [key, value] of Object.entries(patch)) {
      if (!Array.isArray(value)) continue;
      const isFileList = value.some(
        (item) => item && typeof item === 'object' && 'url' in item,
      );
      if (!isFileList) continue;
      result[key] = value
        .filter((item) => item && attached.has(item.name))
        .map((item) => {
          const stored = attached.get(item.name);
          return {
            name: stored.name,
            label: String(item.label ?? stored.label ?? '').slice(0, 500),
            // Для старых файлов (не наш формат имени) оставляем сохранённый URL
            url: isStoredFileName(stored.name) ? this.fileUrl(stored.name) : stored.url,
            mimetype: stored.mimetype,
          };
        });
    }
    return result;
  }

  // Удалить файл можно только у документа, к которому есть доступ на изменение,
  // и только если файл прикреплён именно к этому документу
  async removeReportFile(user, { reportId, name }: { reportId: number; name: string }) {
    const report = await this.getReportForUser(user, reportId);
    this.assertEditable(user, report);
    this.assertNotFileReport(report);
    if (!isStoredFileName(name) || !this.attachedFiles(report.content).has(name)) {
      throw new HttpException('Файл не найден в документе', HttpStatus.NOT_FOUND);
    }
    await this.filesService.removeFile({ name });
    return { removed: name };
  }

  // Отправить на проверку можно только подписанный документ
  async sendReport(user, { id }) {
    const report = await this.getReportForUser(user, id);
    this.assertStatus(
      report,
      [REPORT_STATUS.SIGNED],
      'Отправить можно только подписанный документ',
    );
    await this.updateReportStatus(report.id, REPORT_STATUS.SENT);
  }

  // Эмитент может отозвать свой подписанный/отправленный документ,
  // сотрудник биржи — отклонить отправленный или отозвать принятие
  async rejectReport(user, { id }) {
    const report = await this.getReportForUser(user, id);
    if (isFileReport(report)) return this.withdrawFileReport(user, report);
    const allowed = isStaff(user)
      ? [REPORT_STATUS.SENT, REPORT_STATUS.ACCEPTED, REPORT_STATUS.SIGNED]
      : [REPORT_STATUS.SENT, REPORT_STATUS.SIGNED];
    this.assertStatus(report, allowed, 'Документ в текущем статусе нельзя отклонить');
    return this.updateReportStatus(report.id, REPORT_STATUS.REJECTED);
  }

  // Файловый отчёт загрузила биржа, эмитенту возвращать нечего: отзыв снимает
  // публикацию и возвращает документ сотрудникам на обработку
  private async withdrawFileReport(user, report: Report) {
    if (!isStaff(user)) {
      throw new ForbiddenException('Документ загружен биржей, отклонить его нельзя');
    }
    this.assertStatus(
      report,
      [REPORT_STATUS.ACCEPTED],
      'Документ ещё не опубликован: измените или удалите его',
    );
    report.statusId = REPORT_STATUS.SENT;
    report.confirm_date = null;
    return report.save();
  }

  // Публичный просмотр: принятый документ доступен всем,
  // остальные — только своей компании и сотрудникам биржи
  async getReportForView(user, id: unknown) {
    const reportId = Number(id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      throw new HttpException('Документ не найден', HttpStatus.NOT_FOUND);
    }
    const report = await this.getReportById(reportId);
    const canView =
      report &&
      (Number(report.statusId) === REPORT_STATUS.ACCEPTED ||
        isStaff(user) ||
        (user && report.companyId === user.companyId));
    if (!canView) {
      throw new HttpException('Документ не найден', HttpStatus.NOT_FOUND);
    }
    return report;
  }

  async getReportById(id: number) {
    const report = await this.reportRepository.findOne({
      where: { id },
      include: [
        {
          model: this.edsRepository,
          attributes: ['cert', 'typeId'],
        },
        {
          model: this.companyRepository,
          attributes: ['name'],
        },
        {
          model: this.reportTypesRepository,
          attributes: ['title', 'tempId', 'groupId'],
        },
      ],
    });
    return report;
  }

  async getSignPayload(user, id: number) {
    const report = await this.getReportForUser(user, id);
    return { payload: JSON.stringify(report.content ?? {}) };
  }

  async getReports(
    { roles, userId, companyId },
    {
      limit,
      page,
      companyId: filterCompanyId,
      typeId,
      statusId,
      excludeStatusId,
      dateFrom,
      dateTo,
    },
  ) {
    const { id } = roles[0];
    const isAdmin = roles.some((role) =>
      ['ADMIN', 'MODERATOR'].includes(role.title),
    );
    console.log('companyId ------ ', companyId)
    const { report_types, report_status } =
      await this.roleAllowedReportsRepository.findOne({
        where: { roleId: id },
      });
    const parsedLimit = Number(limit) || 10;
    const parsedPage = Number(page) || 1;
    const parsedCompanyId = Number(filterCompanyId);
    const parsedTypeId = Number(typeId);
    const parsedStatusId = Number(statusId);
    const offset = (parsedPage - 1) * parsedLimit;
    // Статусы, которые нужно скрыть (вкладки «На обработке» / «Принятые»):
    // excludeStatusId=4 или excludeStatusId=2,4
    const excludedStatuses = String(excludeStatusId ?? '')
      .split(',')
      .map(Number)
      .filter((status) => Number.isInteger(status) && status > 0);
    const hasStatusFilter = Number.isInteger(parsedStatusId) && parsedStatusId > 0;

    const reportWhere: any = {};
    if (isAdmin) {
      reportWhere.statusId = report_status;
      // Файловые отчёты видны всем сотрудникам биржи, даже если Приложение 2-1
      // не входит в типы роли (у модератора — только листинговые)
      reportWhere[Op.or] = [{ typeId: report_types }, isFileReportLiteral()];
      if (Number.isInteger(parsedCompanyId) && parsedCompanyId > 0) {
        reportWhere.companyId = parsedCompanyId;
      }
      if (Number.isInteger(parsedTypeId) && parsedTypeId > 0) {
        delete reportWhere[Op.or];
        reportWhere.typeId = parsedTypeId;
      }
      if (hasStatusFilter) {
        reportWhere.statusId = parsedStatusId;
      } else if (excludedStatuses.length > 0) {
        reportWhere.statusId = (report_status || []).filter(
          (status) => !excludedStatuses.includes(Number(status)),
        );
      }
    } else {
      reportWhere.companyId = companyId;
      if (Number.isInteger(parsedTypeId) && parsedTypeId > 0) {
        reportWhere.typeId = parsedTypeId;
      }
      if (hasStatusFilter) {
        reportWhere.statusId = parsedStatusId;
      } else if (excludedStatuses.length > 0) {
        reportWhere.statusId = { [Op.notIn]: excludedStatuses };
      }
    }
    if (dateFrom || dateTo) {
      reportWhere.updatedAt = {};
      if (dateFrom) {
        reportWhere.updatedAt[Op.gte] = new Date(dateFrom);
      }
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        reportWhere.updatedAt[Op.lte] = to;
      }
    }
    const reports = await this.reportRepository.findAndCountAll({
      include: [
        {
          model: this.reportTypesRepository,
        },
        {
          model: this.reportStatusRepository,
        },
        {
          model: this.userRepository,
          attributes: ['firstName', 'id'],
        },
        {
          model: this.companyRepository,
          attributes: ['name', 'id'],
        },
        {
          model: this.edsRepository,
          attributes: ['cert', 'typeId'],
        },
        {
          model: this.receiptRepository,
          attributes: ['id'],
        },
      ],
      attributes: {
        exclude: ['content', 'createdAt'],
        include: [
          [isFileReportLiteral(), 'is_file'],
          // Период и год отчётного периода (Приложение 2-1: period/year,
          // листинговый отчёт: listing_period/listing_year) — для списка,
          // без выгрузки всего content
          [
            sequelize.literal(
              `COALESCE("Report"."content"->>'period', "Report"."content"->>'listing_period')`,
            ),
            'period',
          ],
          [
            sequelize.literal(
              `COALESCE("Report"."content"->>'year', "Report"."content"->>'listing_year')`,
            ),
            'year',
          ],
          [
            sequelize.fn('TO_CHAR', sequelize.col('send_date'), 'DD-MM-YYYY'),
            'send_date',
          ],
          [
            sequelize.fn(
              'TO_CHAR',
              sequelize.col('confirm_date'),
              'DD-MM-YYYY',
            ),
            'confirm_date',
          ],
        ],
      },
      where: reportWhere,
      limit: parsedLimit,
      offset,
      order: [['updatedAt', 'DESC']],
    });
    return reports;
  }

  async getReportStatuses() {
    return this.reportStatusRepository.findAll({
      attributes: ['id', 'title', 'type'],
      order: [['id', 'ASC']],
    });
  }

  async getReportTypes() {
    const types = await this.reportGroupsRepository.findAll({
      include: [
        {
          model: this.reportTypesRepository,
          attributes: ['title', 'id', 'tempId'],
        },
      ],
    });
    return types;
  }

  async getReportsByGroupType({ type, reportId }, { userId }) {
    const reports = await this.reportRepository.findAll({
      where: {
        typeId: type,
        id: {
          [Op.ne]: reportId,
        },
        userId,
      },
      attributes: [
        [
          sequelize.fn('TO_CHAR', sequelize.col('confirm_date'), 'DD-MM-YYYY'),
          'confirm_date',
        ],
        'content',
        'id',
      ],
      include: [
        {
          model: this.reportTypesRepository,
        },
      ],
      order: [['send_date', 'DESC']],
    });
    return reports;
  }

  async getReportTypeById(id: number) {
    const type = await this.reportTypesRepository.findByPk(id);
    return type;
  }

  async getReportTemplate(tid: number) {
    const template = await this.reportTemplatesRepository.findByPk(tid);
    return template;
  }

  checkFinancialStatements(data) {
    let count = 0;
    for (const key in data) {
      if (key.startsWith('financial_statement') && data[key] != "") {
        count++
      }
    }
    return count >= 68;
  }

  async updateReportStatus(reportId, status) {
    try {
      const report = await this.getReportById(reportId);
      if(status == 2 && report.typeId == 1 && !this.checkFinancialStatements(report.content)) {
        // throw new HttpException('Пункт финансовая отчетность эмитента не все поля заполнены', HttpStatus.BAD_REQUEST);
        throw new Error('Приложение 2-1 пункт финансовая отчетность эмитента не все поля заполнены');
      }
      if (status == 2) {
        report.send_date = new Date();
      }
      if (status == 4) {
        // У файлового отчёта дату публикации выбирает сотрудник биржи
        const publicationDate = publicationDateOf(report);
        report.confirm_date = publicationDate ?? new Date();
        if (publicationDate) report.send_date = publicationDate;
      }
      if (status == 3) {
        report.send_date = null;
        await this.edsRepository.destroy({ where: { reportId } });
      }
      report.statusId = status;
      const saved = await report.save();
      // Уведомляем только после успешного сохранения. Не ждём отправки:
      // BotService сам ловит ошибки Telegram и не роняет запрос.
      if (status == 2) {
        this.botService.sendNoticeForAdmin(report);
      }
      if (status == 4 && report.type.groupId == 2) {
        this.botService.sendNoticeForKseNewsChannel(report);
      }
      return saved;
    } catch (error) {
      throw new HttpException(
        error.message,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  // Удалить можно черновик, отклонённый или подписанный (но не отправленный/принятый) документ.
  // Эмитент — только свой, из сотрудников биржи — только администратор.
  async removeReport(user, { reportId }) {
    if (isStaff(user) && !isAdmin(user)) {
      throw new ForbiddenException('Недостаточно прав для удаления документа');
    }
    const report = await this.getReportForUser(user, reportId);
    this.assertStatus(
      report,
      // Файловый отчёт не бывает черновиком: удаляем до публикации
      isFileReport(report) && isAdmin(user)
        ? [...REMOVABLE_STATUSES, REPORT_STATUS.SENT]
        : REMOVABLE_STATUSES,
      'Документ в текущем статусе нельзя удалить',
    );
    const files = [...this.attachedFiles(report.content).keys()];
    await this.reportRepository.destroy({ where: { id: report.id } });
    // Файлы удаляем после записи в БД; removeFile сам отбрасывает недопустимые имена
    for (const name of files) {
      await this.filesService.removeFile({ name });
    }
  }

  async getOiKseReports({ oi_company_id, type }) {
    const conditions =
      type == 'listing'
        ? {
            companyId: oi_company_id,
            statusId: 4,
            typeId: 2,
          }
        : {
            companyId: oi_company_id,
            statusId: 4,
          };

    const reports = await this.reportRepository.findAll({
      where: conditions,
      include: [
        {
          model: this.reportTypesRepository,
        },
        {
          model: this.companyRepository,
        },
      ],
      attributes: [
        'content',
        'id',
        'typeId',
        [
          sequelize.fn('TO_CHAR', sequelize.col('confirm_date'), 'YYYY-MM-DD'), 
          // sequelize.fn('TO_CHAR', sequelize.col('confirm_date'), 'DD.MM.YYYY'), 
          'confirm_date',
        ],
      ],
    });
    return reports;
  }
  async getOiKseLastNews() {
    const reports = await this.reportRepository.findAll({
      where: {
        statusId: 4,
      },
      include: [
        {
          model: this.reportTypesRepository,
          where: {
            groupId: 2,
          },
          attributes: ['tempId', 'title'],
        },
        {
          model: this.companyRepository,
          attributes: ['name'],
        },
      ],
      attributes: [
        'id',
        'typeId',
        'confirm_date',
        // [
        //   sequelize.fn(
        //     'TO_CHAR',
        //     sequelize.col('confirm_date'),
        //     'DD-MM-YYYY HH24:MI:SS',
        //   ),
        //   'confirm_date',
        // ],
      ],
      order: [['confirm_date', 'desc']],
      limit: 3,
    });
    return reports;
  }
  async getOiKseAllNews({ page, limit }) {
    const offset = (page - 1) * limit;
    const reports = await this.reportRepository.findAll({
      where: {
        statusId: 4,
      },
      include: [
        {
          model: this.reportTypesRepository,
          where: {
            groupId: 2,
          },
          attributes: ['tempId', 'title'],
        },
        {
          model: this.companyRepository,
          attributes: ['name'],
        },
      ],
      attributes: [
        'id',
        'typeId',
        'confirm_date',
        'content',
        // [
        //   sequelize.fn(
        //     'TO_CHAR',
        //     sequelize.col('confirm_date'),
        //     'DD-MM-YYYY HH24:MI:SS',
        //   ),
        //   'confirm_date',
        // ],
      ],
      order: [['confirm_date', 'desc']],
      offset,
      limit,
    });
    return reports;
  }
  async getOiKseListingProspectReports(){
  const reports = await this.reportRepository.findAll({
    where: {
      statusId: 4,
      typeId: 2,
    },
    attributes: [
      'companyId',
      'id',
      // [
      //   sequelize.fn('TO_CHAR', sequelize.col('confirm_date'), 'DD.MM.YYYY'),
      //   'confirm_date',
      // ],
      'confirm_date', // ← оставляем Date
      [sequelize.literal(`content->'prospect'`), 'prospect'],
    ],
    raw: true,
  });
  return reports;
  }
}
