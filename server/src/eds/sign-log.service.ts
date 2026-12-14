import { HttpException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions } from 'sequelize';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { SignLog, SignLogCreateAttrs } from './entities/sign-log.entity';

const TOKEN_KINDS = ['cloud', 'rutoken', 'jacarta', 'enotoken'];
const MAX_TEXT = 2000;
const MAX_JSON = 20000;
// Ключи, которые не должны попасть в лог ни при каких условиях.
const SECRET_KEYS = /^(pin|password|pass|pincode|signature|hash|payload|token)$/i;

@Injectable()
export class SignLogService {
  private readonly logger = new Logger(SignLogService.name);

  constructor(@InjectModel(SignLog) private signLogRepository: typeof SignLog) {}

  private text(value: unknown, max = MAX_TEXT): string | undefined {
    if (value == null || value === '') return undefined;
    const str = typeof value === 'string' ? value : String(value);
    return str.length > max ? `${str.slice(0, max)}…` : str;
  }

  // Убирает секреты и вложения (cert/PEM большие, но полезны — оставляем,
  // а PIN, подпись и данные документа вырезаем), ограничивает размер.
  private json(value: unknown): object | undefined {
    if (value == null || typeof value !== 'object') return undefined;
    try {
      const clean = JSON.parse(
        JSON.stringify(value, (key, v) => (SECRET_KEYS.test(key) ? undefined : v)),
      );
      const raw = JSON.stringify(clean);
      if (raw.length <= MAX_JSON) return clean;
      return { truncated: true, preview: raw.slice(0, MAX_JSON) };
    } catch {
      return undefined;
    }
  }

  private requestMeta(req) {
    return {
      userId: req?.user?.userId,
      companyId: req?.user?.companyId,
      userAgent: this.text(req?.headers?.['user-agent'], 500),
      // req.ip учитывает X-Forwarded-For только от доверенного прокси (trust proxy в main.ts),
      // первый элемент заголовка клиент может подделать.
      ip: this.text(req?.ip || req?.socket?.remoteAddress, 100),
    };
  }

  private async save(attrs: SignLogCreateAttrs) {
    try {
      await this.signLogRepository.create(attrs);
    } catch (error) {
      // Журнал не должен ломать подпись.
      this.logger.error(`Не удалось сохранить лог подписи: ${error?.message ?? error}`);
    }
  }

  // Ошибка из браузера: плагин, устройство, сертификат, PIN, подпись.
  async recordClient(req, body) {
    const tokenKind = TOKEN_KINDS.includes(body?.tokenKind) ? body.tokenKind : undefined;
    const reportId = Number(body?.reportId);
    await this.save({
      ...this.requestMeta(req),
      reportId: Number.isFinite(reportId) ? reportId : undefined,
      tokenKind,
      source: 'client',
      stage: this.text(body?.stage, 50),
      message: this.text(body?.message) || 'Без текста ошибки',
      errorCode: this.text(body?.errorCode, 100),
      cert: this.json(body?.cert),
      device: this.json(body?.device),
      details: this.json(body?.details),
    });
    return { ok: true };
  }

  // Отказ сервера при подписи (проверка владельца, CDS, данные отчёта…).
  async recordServer(req, tokenKind: string, stage: string, error, body?) {
    const isHttp = error instanceof HttpException;
    const response = isHttp ? error.getResponse() : undefined;
    const message =
      (typeof response === 'string' && response) ||
      (response as any)?.message ||
      error?.message ||
      String(error);
    const reportId = Number(body?.reportId);
    await this.save({
      ...this.requestMeta(req),
      reportId: Number.isFinite(reportId) ? reportId : undefined,
      tokenKind,
      source: 'server',
      stage,
      message: this.text(Array.isArray(message) ? message.join('; ') : message) || 'Ошибка',
      status: isHttp ? error.getStatus() : 500,
      cert: this.json(body?.cert),
      device: this.json(body?.device),
      details: error?.certCheck
        ? this.json({ 'Проверка сертификата': error.certCheck })
        : isHttp
          ? undefined
          : this.json({ stack: this.text(error?.stack, 4000) }),
    });
  }

  // Сводка для графиков: сколько ошибок по типам токенов, этапам,
  // самые частые тексты и динамика по дням за последние `days` дней.
  async stats({ days }) {
    const period = Math.min(Math.max(Number(days) || 30, 1), 365);
    const since = new Date(Date.now() - period * 24 * 60 * 60 * 1000);
    const where = { createdAt: { [Op.gte]: since } };
    const fn = this.signLogRepository.sequelize.fn;
    const col = this.signLogRepository.sequelize.col;
    const count = [fn('COUNT', col('id')), 'count'] as any;
    const group = (field: string, limit?: number) =>
      this.signLogRepository.findAll({
        where,
        attributes: [field, count],
        group: [field],
        order: [[fn('COUNT', col('id')), 'DESC']],
        limit,
        raw: true,
      });
    const day = fn('date_trunc', 'day', col('createdAt'));
    const [total, users, byToken, byStage, bySource, topMessages, byDay] =
      await Promise.all([
        this.signLogRepository.count({ where }),
        this.signLogRepository.count({ where, distinct: true, col: 'userId' }),
        group('tokenKind'),
        group('stage'),
        group('source'),
        group('message', 8),
        this.signLogRepository.findAll({
          where,
          attributes: [[day, 'day'], count],
          group: [day as any],
          order: [[day, 'ASC']],
          raw: true,
        }),
      ]);
    return { days: period, total, users, byToken, byStage, bySource, topMessages, byDay };
  }

  async findAll({ page, limit, search, tokenKind, source }) {
    const pageNum = Math.max(Number(page) || 1, 1);
    const size = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const where: WhereOptions = {};
    if (TOKEN_KINDS.includes(tokenKind)) where['tokenKind'] = tokenKind;
    if (source === 'client' || source === 'server') where['source'] = source;
    const term = String(search || '').trim();
    if (term) {
      const like = { [Op.iLike]: `%${term}%` };
      where[Op.or as any] = [
        { message: like },
        { '$user.login$': like },
        { '$user.lastName$': like },
        { '$company.name$': like },
      ];
    }
    const { rows, count } = await this.signLogRepository.findAndCountAll({
      where,
      include: [
        { model: User, attributes: ['id', 'login', 'firstName', 'lastName', 'inn'] },
        { model: Company, attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'DESC']],
      limit: size,
      offset: (pageNum - 1) * size,
      subQuery: false,
    });
    return { rows, count, page: pageNum, limit: size };
  }
}
