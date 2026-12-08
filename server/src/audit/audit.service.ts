import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions } from 'sequelize';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { AuditLog, AuditLogCreateAttrs } from './entities/audit-log.entity';
import { AUDIT_CATEGORIES } from './audit-actions';

const MAX_BODY = 8000;
const MAX_TEXT = 2000;
// Значения этих полей в журнал не попадают (заменяются на «***»)
const SECRET_KEYS =
  /^(password|currentPassword|newPassword|confirmPassword|repeatPassword|pass|pin|byPin|pincode|refreshToken|accessToken|token|signature|hash|payload|nonce|secret|userToken|signedDocument)$/i;
// Большие служебные поля: оставляем только отметку, что они были
const BULKY_KEYS = /^(cert|device|details)$/i;
const USER_CACHE_TTL_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type UserInfo = { login?: string; userName?: string; companyName?: string };

@Injectable()
export class AuditService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditService.name);
  private readonly userCache = new Map<number, { at: number; info: UserInfo }>();
  private cleanupTimer: NodeJS.Timeout;

  constructor(
    @InjectModel(AuditLog) private auditRepository: typeof AuditLog,
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Company) private companyRepository: typeof Company,
  ) {}

  // Старые записи удаляем раз в сутки (AUDIT_RETENTION_DAYS, по умолчанию 365 дней)
  onModuleInit() {
    const run = () => this.cleanup().catch(() => undefined);
    setTimeout(run, 60 * 1000).unref?.();
    this.cleanupTimer = setInterval(run, DAY_MS);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy() {
    clearInterval(this.cleanupTimer);
  }

  private async cleanup() {
    const days = Number(process.env.AUDIT_RETENTION_DAYS) || 365;
    const removed = await this.auditRepository.destroy({
      where: { createdAt: { [Op.lt]: new Date(Date.now() - days * DAY_MS) } },
    });
    if (removed) this.logger.log(`Удалено старых записей журнала: ${removed}`);
  }

  text(value: unknown, max = MAX_TEXT): string | undefined {
    if (value == null || value === '') return undefined;
    const str = typeof value === 'string' ? value : String(value);
    return str.length > max ? `${str.slice(0, max)}…` : str;
  }

  // Тело запроса без секретов и с ограничением размера
  sanitizeBody(body: unknown, file?: any): object | undefined {
    const result: Record<string, any> = {};
    if (body && typeof body === 'object' && Object.keys(body).length) {
      try {
        Object.assign(
          result,
          JSON.parse(
            JSON.stringify(body, (key, value) => {
              if (key && SECRET_KEYS.test(key)) return '***';
              if (key && BULKY_KEYS.test(key) && value && typeof value === 'object') {
                return '[данные скрыты]';
              }
              return value;
            }),
          ),
        );
      } catch {
        result.unreadable = true;
      }
    }
    if (file) {
      result.file = {
        name: this.text(file.originalname, 200),
        size: file.size,
        mimetype: file.mimetype,
      };
    }
    if (!Object.keys(result).length) return undefined;
    const raw = JSON.stringify(result);
    return raw.length <= MAX_BODY
      ? result
      : { truncated: true, preview: raw.slice(0, MAX_BODY) };
  }

  // Логин, ФИО и компания пользователя (с кэшем, чтобы не ходить в БД на каждый запрос)
  async userInfo(userId?: number, companyId?: number): Promise<UserInfo> {
    if (!userId) return {};
    const cached = this.userCache.get(userId);
    if (cached && Date.now() - cached.at < USER_CACHE_TTL_MS) return cached.info;
    const user = await this.userRepository.findByPk(userId, {
      attributes: ['login', 'firstName', 'lastName', 'companyId'],
    });
    const company = await this.companyRepository.findByPk(
      user?.companyId ?? companyId,
      { attributes: ['name'] },
    );
    const info: UserInfo = {
      login: user?.login,
      userName:
        [user?.lastName, user?.firstName].filter(Boolean).join(' ') || undefined,
      companyName: company?.name,
    };
    this.userCache.set(userId, { at: Date.now(), info });
    return info;
  }

  async record(attrs: AuditLogCreateAttrs) {
    try {
      await this.auditRepository.create(attrs);
    } catch (error) {
      // Журнал не должен ломать работу системы
      this.logger.error(`Не удалось записать журнал: ${error?.message ?? error}`);
    }
  }

  async findAll(query) {
    const pageNum = Math.max(Number(query.page) || 1, 1);
    const size = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const where: WhereOptions = {};
    if (AUDIT_CATEGORIES.includes(query.category)) where['category'] = query.category;
    if (query.result === 'success') where['success'] = true;
    if (query.result === 'error') where['success'] = false;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(query.method)) {
      where['method'] = query.method;
    }
    const userId = Number(query.userId);
    if (Number.isInteger(userId) && userId > 0) where['userId'] = userId;
    const companyId = Number(query.companyId);
    if (Number.isInteger(companyId) && companyId > 0) where['companyId'] = companyId;
    const entityId = Number(query.entityId);
    if (Number.isInteger(entityId) && entityId > 0) where['entityId'] = entityId;

    const range: any = {};
    const from = new Date(query.dateFrom);
    const to = new Date(query.dateTo);
    if (query.dateFrom && !isNaN(from.getTime())) range[Op.gte] = from;
    if (query.dateTo && !isNaN(to.getTime())) range[Op.lte] = to;
    if (Object.getOwnPropertySymbols(range).length) where['createdAt'] = range;

    const term = String(query.search || '').trim().slice(0, 200);
    if (term) {
      const like = { [Op.iLike]: `%${term}%` };
      where[Op.or as any] = [
        { login: like },
        { userName: like },
        { companyName: like },
        { action: like },
        { path: like },
        { error: like },
        { ip: like },
      ];
    }
    const { rows, count } = await this.auditRepository.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: size,
      offset: (pageNum - 1) * size,
    });
    return { rows, count, page: pageNum, limit: size };
  }

  // Сводка за период: сколько действий, ошибок, неудачных входов и активных пользователей
  async summary(days = 7) {
    const period = Math.min(Math.max(Number(days) || 7, 1), 365);
    const since = new Date(Date.now() - period * DAY_MS);
    const where = { createdAt: { [Op.gte]: since } };
    const [total, errors, failedLogins, users] = await Promise.all([
      this.auditRepository.count({ where }),
      this.auditRepository.count({ where: { ...where, success: false } }),
      this.auditRepository.count({
        where: {
          ...where,
          category: 'auth',
          success: false,
          path: { [Op.in]: ['/auth/login', '/auth/cloud-eds-confirm'] },
        },
      }),
      this.auditRepository.count({ where, distinct: true, col: 'userId' }),
    ]);
    return { days: period, total, errors, failedLogins, users };
  }
}
