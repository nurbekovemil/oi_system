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

// Учётки, заблокированные после неудачных входов. Снять блокировку может только администратор.
// Лимиты запросов и блокировки по IP делает внешний nginx-прокси.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('security')
export class SecurityController {
  constructor(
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
    const names = await this.companyNames(lockedUsers.map((u) => u.companyId));
    const fullName = (u: User) =>
      [u.lastName, u.firstName].filter(Boolean).join(' ') || undefined;

    return {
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
  async unblock(@Body() body: { type?: string; userId?: number }) {
    if (body?.type === 'account') {
      const user = await this.userRepository.findByPk(Number(body.userId));
      if (!user) throw new NotFoundException('Пользователь не найден');
      await user.update({ failedLoginAttempts: 0, lockedUntil: null });
      return { released: 1, userId: user.id };
    }
    throw new BadRequestException('Неизвестный тип блокировки');
  }
}
