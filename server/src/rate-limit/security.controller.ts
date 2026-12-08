import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesGuard } from 'src/auth/roles.guard';
import { Roles } from 'src/auth/roles-auth.decorator';
import { User } from 'src/users/entities/user.entity';
import { Company } from 'src/companies/entities/company.entity';
import { RateLimitService } from './rate-limit.service';

const RULE_TITLES: Record<string, string> = {
  global: 'Общий лимит запросов',
  login: 'Попытки входа',
  'login-hour': 'Попытки входа за час',
  refresh: 'Обновление сессии',
  'cloud-pin-ip': 'Запросы ПИН-кода (IP)',
  'cloud-pin-inn': 'Запросы ПИН-кода (ИНН)',
  'sign-pin': 'Подпись облачной ЭЦП',
  'change-password': 'Смена пароля',
  'reset-password': 'Сброс пароля',
  'sign-errors': 'Журнал ошибок подписи',
  mutations: 'Изменение данных',
  uploads: 'Загрузка файлов',
  public: 'Публичный API',
  search: 'Поиск',
};

// Блокировки: превышенные лимиты запросов и учётки, заблокированные после
// неудачных входов. Снять их может только администратор.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('security')
export class SecurityController {
  constructor(
    private rateLimitService: RateLimitService,
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Company) private companyRepository: typeof Company,
  ) {}

  private async companyNames(ids: number[]) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return new Map<number, string>();
    const companies = await this.companyRepository.findAll({
      where: { id: unique },
      attributes: ['id', 'name'],
    });
    return new Map(companies.map((c) => [c.id, c.name]));
  }

  @Get('/blocks')
  async getBlocks() {
    const blocked = this.rateLimitService.listBlocked();
    const userIds = blocked
      .filter((b) => b.subject.startsWith('user:'))
      .map((b) => Number(b.subject.slice(5)))
      .filter(Boolean);
    const users = userIds.length
      ? await this.userRepository.findAll({
          where: { id: userIds },
          attributes: ['id', 'login', 'firstName', 'lastName', 'companyId'],
        })
      : [];
    const lockedUsers = await this.userRepository.findAll({
      where: { lockedUntil: { [Op.gt]: new Date() } },
      attributes: [
        'id',
        'login',
        'firstName',
        'lastName',
        'companyId',
        'lockedUntil',
        'failedLoginAttempts',
      ],
    });
    const names = await this.companyNames(
      [...users, ...lockedUsers].map((u) => u.companyId),
    );
    const userById = new Map(users.map((u) => [u.id, u]));
    const fullName = (u: User) =>
      [u.lastName, u.firstName].filter(Boolean).join(' ') || undefined;

    return {
      rateLimits: blocked.map((b) => {
        const [type, ...rest] = b.subject.split(':');
        const value = rest.join(':');
        const user = type === 'user' ? userById.get(Number(value)) : undefined;
        return {
          subject: b.subject,
          type,
          value,
          until: new Date(b.until),
          user: user && {
            id: user.id,
            login: user.login,
            name: fullName(user),
            companyName: names.get(user.companyId),
          },
          rules: b.rules.map((r) => ({
            ...r,
            title: RULE_TITLES[r.name] || r.name,
            resetAt: new Date(r.resetAt),
          })),
        };
      }),
      lockedAccounts: lockedUsers.map((u) => ({
        id: u.id,
        login: u.login,
        name: fullName(u),
        companyName: names.get(u.companyId),
        lockedUntil: u.lockedUntil,
        failedLoginAttempts: u.failedLoginAttempts,
      })),
    };
  }

  @Post('/unblock')
  async unblock(@Body() body: { type?: string; subject?: string; userId?: number }) {
    if (body?.type === 'rate') {
      const subject = String(body.subject || '').slice(0, 120);
      if (!subject) throw new BadRequestException('Не указано, что разблокировать');
      const removed = this.rateLimitService.release(subject);
      return { released: removed, subject };
    }
    if (body?.type === 'account') {
      const user = await this.userRepository.findByPk(Number(body.userId));
      if (!user) throw new NotFoundException('Пользователь не найден');
      await user.update({ failedLoginAttempts: 0, lockedUntil: null });
      // Счётчики лимитов по этому пользователю тоже сбрасываем
      this.rateLimitService.release(`user:${user.id}`);
      return { released: 1, userId: user.id };
    }
    throw new BadRequestException('Неизвестный тип блокировки');
  }
}
