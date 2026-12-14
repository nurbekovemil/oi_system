import { CreateUserDto } from './dto/create-user.dto';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { User } from './entities/user.entity';
import * as bcrypt from 'bcryptjs';
import { Company } from 'src/companies/entities/company.entity';
import { Op, Sequelize } from 'sequelize';
import { DataType } from 'sequelize-typescript';
import { UserTemp } from './entities/user-temp.entity';
import { UpdateUserDto } from './dto/update-user.dto';
import { Roles } from 'src/roles/entities/role.entity';
import { RolesService } from 'src/roles/roles.service';
import { Token } from 'src/token/entities/token.entity';
import { hasRole, isAdmin } from 'src/auth/access';
import {
  generateTempPassword,
  isLocked,
  isPasswordExpired,
  passwordPolicy,
} from 'src/auth/password-policy';

// Статус учётной записи для списка и профиля
export type UserStatus = 'locked' | 'temp' | 'expired' | 'active';
export function userStatus(user: {
  lockedUntil?: Date | null;
  mustChangePassword?: boolean;
  passwordChangedAt?: Date | null;
}): UserStatus {
  if (isLocked(user)) return 'locked';
  if (user.mustChangePassword) return 'temp';
  if (isPasswordExpired(user)) return 'expired';
  return 'active';
}
@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @InjectModel(User) private userRepository: typeof User,
    @InjectModel(Roles) private roleRepository: typeof Roles,
    @InjectModel(UserTemp) private userTempRepository: typeof UserTemp,
    @InjectModel(Company) private companyRepository: typeof Company,
    @InjectModel(Token) private tokenRepository: typeof Token,
    private roleService: RolesService,
  ) {}
  // synchronize: true не добавляет колонки в существующую таблицу — добавляем сами
  async onModuleInit() {
    const qi = this.userRepository.sequelize.getQueryInterface();
    const columns = await qi.describeTable('users');
    if (!columns.failedLoginAttempts) {
      await qi.addColumn('users', 'failedLoginAttempts', {
        type: DataType.INTEGER,
        allowNull: false,
        defaultValue: 0,
      });
    }
    if (!columns.lockedUntil) {
      await qi.addColumn('users', 'lockedUntil', {
        type: DataType.DATE,
        allowNull: true,
      });
    }
    if (!columns.passwordChangedAt) {
      // Существующим пользователям отсчёт месяца начинается с момента обновления
      await qi.addColumn('users', 'passwordChangedAt', {
        type: DataType.DATE,
        allowNull: true,
        defaultValue: Sequelize.fn('NOW'),
      });
    }
    if (!columns.mustChangePassword) {
      await qi.addColumn('users', 'mustChangePassword', {
        type: DataType.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
  }

  // Модератор не может управлять администраторами и выдавать роль ADMIN
  private async assertCanManage(actor, target: User | null, roleId?: number) {
    if (isAdmin(actor)) return;
    if (target && hasRole(target, 'ADMIN')) {
      throw new ForbiddenException('Недостаточно прав для изменения администратора');
    }
    if (roleId != null) {
      const role = await this.roleRepository.findByPk(roleId);
      if (role?.title === 'ADMIN') {
        throw new ForbiddenException('Недостаточно прав для назначения роли администратора');
      }
    }
  }

  private async assertRoleExists(roleId: number) {
    const role = await this.roleRepository.findByPk(roleId);
    if (!role) {
      throw new HttpException('Роль не найдена', HttpStatus.BAD_REQUEST);
    }
  }

  async createUser(actor, createUserDto: CreateUserDto) {
    const login = String(createUserDto?.login ?? '').trim();
    // Без пароля в запросе — выдаём временный, он вернётся администратору один раз
    const generated = !createUserDto?.password;
    const password = generated
      ? generateTempPassword()
      : String(createUserDto.password);
    if (!login) {
      throw new HttpException('Укажите логин', HttpStatus.BAD_REQUEST);
    }
    if (password.length < passwordPolicy.minLength) {
      throw new HttpException(
        `Пароль должен содержать не менее ${passwordPolicy.minLength} символов`,
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.assertRoleExists(createUserDto.roleId);
    await this.assertCanManage(actor, null, createUserDto.roleId);
    const condidate = await this.userRepository.findOne({ where: { login } });
    if (condidate) {
      throw new HttpException(
        { message: `Пользователь ${login} уже существует` },
        HttpStatus.BAD_REQUEST,
      );
    }
    const hashPassword = await bcrypt.hash(password, passwordPolicy.bcryptRounds);
    // Явно перечисляем поля, чтобы из тела запроса нельзя было задать служебные
    const user = await this.userRepository.create({
      login,
      password: hashPassword,
      companyId: createUserDto.companyId,
      firstName: createUserDto.firstName,
      lastName: createUserDto.lastName,
      inn: createUserDto.inn,
      // Пароль задал администратор — пользователь сменит его при первом входе
      mustChangePassword: true,
      passwordChangedAt: new Date(),
    });
    await this.roleService.createRole({
      roleId: createUserDto.roleId,
      userId: user.id,
    });
    if (generated) {
      const expiresAt = new Date(
        Date.now() + passwordPolicy.tempPasswordTtlHours * 60 * 60 * 1000,
      );
      return { id: user.id, login, password, expiresAt };
    }
    return { id: user.id };
  }

  async isLoginAvailable(login: string, exceptId?: number) {
    const value = String(login ?? '').trim();
    if (!value) return { available: false };
    const user = await this.userRepository.findOne({
      where: { login: value },
      attributes: ['id'],
    });
    return { available: !user || user.id === Number(exceptId) };
  }

  // Счётчики для шапки списка
  async stats() {
    const now = new Date();
    const expiredBefore = new Date(
      Date.now() - passwordPolicy.maxAgeDays * 24 * 60 * 60 * 1000,
    );
    const [total, admins, locked, mustChange] = await Promise.all([
      this.userRepository.count(),
      this.userRepository.count({
        include: [{ model: this.roleRepository, where: { title: 'ADMIN' } }],
        distinct: true,
      }),
      this.userRepository.count({ where: { lockedUntil: { [Op.gt]: now } } }),
      this.userRepository.count({
        where: {
          [Op.or]: [
            { mustChangePassword: true },
            { passwordChangedAt: null },
            { passwordChangedAt: { [Op.lt]: expiredBefore } },
          ],
        },
      }),
    ]);
    return { total, admins, locked, mustChange };
  }

  // Досрочно снимает блокировку после неудачных попыток входа
  async unlockUser(actor, userId: number) {
    const user = await this.findUserByPk(userId);
    if (!user) {
      throw new HttpException('Пользователь не найден', HttpStatus.NOT_FOUND);
    }
    await this.assertCanManage(actor, user);
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await user.save();
    return { id: user.id };
  }

  async getUserByLogin(login: string) {
    return await this.userRepository.findOne({
      where: { login },
      // include: { all: true },
      include: [
        {
          model: this.roleRepository,
          attributes: {
            exclude: ['updatedAt', 'createdAt'],
          },
        },
      ],
    });
  }
  async findUserByPk(id: number) {
    return await this.userRepository.findOne({
      where: { id },
      attributes: {
        exclude: ['createdAt', 'updatedAt'],
      },
      // include: { all: true },
      include: [
        {
          model: this.roleRepository,
          attributes: {
            exclude: ['updatedAt', 'createdAt'],
          },
        },
      ],
    });
  }
  async getTemplate(form_type: string) {
    return await this.userTempRepository.findOne({
      where: { form_type },
    });
  }
  async getUserPasswordForCompare(id: number) {
    return await this.userRepository.findOne({
      where: { id },
      attributes: {
        include: ['password'],
      },
    });
  }
  async updateProfile(userId: number, body) {
    const user = await this.findUserByPk(userId);
    if (!user) {
      throw new HttpException('Пользователь не найден', HttpStatus.NOT_FOUND);
    }
    for (const field of ['firstName', 'lastName', 'inn']) {
      if (body?.[field] !== undefined) {
        user[field] = String(body[field] ?? '').trim().slice(0, 255);
      }
    }
    await user.save();
    const { id, firstName, lastName, inn } = user;
    return { id, firstName, lastName, inn };
  }

  async updateUser(actor, updateUserDto: UpdateUserDto) {
    const user = await this.findUserByPk(updateUserDto?.id);
    if (!user) {
      throw new HttpException('Пользователь не найден', HttpStatus.NOT_FOUND);
    }
    const { roleId } = updateUserDto;
    if (roleId != null) await this.assertRoleExists(roleId);
    await this.assertCanManage(actor, user, roleId);
    // Только разрешённые поля: пароль, блокировку и т.п. так изменить нельзя
    for (const field of ['companyId', 'firstName', 'lastName', 'inn']) {
      if (updateUserDto[field] !== undefined) user[field] = updateUserDto[field];
    }
    if (roleId != null) {
      await this.roleService.updateRole({ roleId, userId: user.id });
    }
    await user.save();
    return { id: user.id };
  }

  async findAll({ page, limit, search, companyId, role, status }) {
    page = Math.max(1, Number(page) || 1);
    limit = Math.min(100, Math.max(1, Number(limit) || 10));
    const offset = (page - 1) * limit;
    const parsedCompanyId = Number(companyId);
    const term = String(search ?? '').trim().slice(0, 100);
    const and: any[] = [];
    if (term) {
      const like = { [Op.iLike]: `%${term}%` };
      and.push({
        [Op.or]: [
          { login: like },
          { firstName: like },
          { lastName: like },
          { inn: like },
          { '$company.name$': like },
        ],
      });
    }
    if (Number.isInteger(parsedCompanyId) && parsedCompanyId > 0) {
      and.push({ companyId: parsedCompanyId });
    }
    const now = new Date();
    const expiredBefore = new Date(
      Date.now() - passwordPolicy.maxAgeDays * 24 * 60 * 60 * 1000,
    );
    const notLocked = {
      [Op.or]: [{ lockedUntil: null }, { lockedUntil: { [Op.lte]: now } }],
    };
    if (status === 'locked') and.push({ lockedUntil: { [Op.gt]: now } });
    if (status === 'temp') and.push(notLocked, { mustChangePassword: true });
    if (status === 'expired') {
      and.push(notLocked, { mustChangePassword: false }, {
        [Op.or]: [
          { passwordChangedAt: null },
          { passwordChangedAt: { [Op.lt]: expiredBefore } },
        ],
      });
    }
    // Всё, что требует смены пароля (совпадает со счётчиком в stats)
    if (status === 'change') {
      and.push({
        [Op.or]: [
          { mustChangePassword: true },
          { passwordChangedAt: null },
          { passwordChangedAt: { [Op.lt]: expiredBefore } },
        ],
      });
    }
    if (status === 'active') {
      and.push(notLocked, { mustChangePassword: false }, {
        passwordChangedAt: { [Op.gte]: expiredBefore },
      });
    }
    const roleTitle = ['ADMIN', 'MODERATOR', 'USER'].includes(role) ? role : null;
    const result = await this.userRepository.findAndCountAll({
      where: and.length ? { [Op.and]: and } : {},
      include: [
        {
          model: this.companyRepository,
          attributes: ['name', 'id'],
        },
        {
          model: this.roleRepository,
          attributes: ['id', 'title', 'description'],
          through: { attributes: [] },
          ...(roleTitle ? { where: { title: roleTitle } } : {}),
        },
      ],
      attributes: [
        'id',
        'login',
        'firstName',
        'lastName',
        'inn',
        'lockedUntil',
        'mustChangePassword',
        'passwordChangedAt',
      ],
      order: [['login', 'ASC']],
      limit,
      offset,
      distinct: true,
      subQuery: false,
    });
    return {
      count: result.count,
      rows: result.rows.map((user) => ({
        ...(user.toJSON() as any),
        status: userStatus(user),
      })),
    };
  }
  async deleteUser(actor, { id }: { id: number }) {
    const user = await this.findUserByPk(Number(id));
    if (!user) {
      throw new HttpException('Пользователь не найден', HttpStatus.NOT_FOUND);
    }
    if (user.id === actor.userId) {
      throw new HttpException('Нельзя удалить свою учётную запись', HttpStatus.BAD_REQUEST);
    }
    await this.assertCanManage(actor, user);
    await this.tokenRepository.destroy({ where: { userId: user.id } });
    return this.userRepository.destroy({ where: { id: user.id } });
  }

  // Выдаёт одноразовый пароль: им можно войти только для того, чтобы задать новый,
  // и только в течение TEMP_PASSWORD_TTL_HOURS часов
  async resetUserPass(actor, userId: number) {
    const user = await this.findUserByPk(userId);
    if (!user) {
      throw new HttpException('Пользователь не найден', HttpStatus.NOT_FOUND);
    }
    await this.assertCanManage(actor, user);
    const tempPassword = generateTempPassword();
    user.password = await bcrypt.hash(tempPassword, passwordPolicy.bcryptRounds);
    user.mustChangePassword = true;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await user.save();
    // Все текущие сессии пользователя завершаются
    await this.tokenRepository.destroy({ where: { userId: user.id } });
    const expiresAt = new Date(
      Date.now() + passwordPolicy.tempPasswordTtlHours * 60 * 60 * 1000,
    );
    return { login: user.login, password: tempPassword, expiresAt };
  }
  async getUserByCompanyId(companyId, inn){
    const user = await this.userRepository.findOne({
      where: {
        companyId,
        inn
      },
      include: [
        {
          model: this.roleRepository,
          attributes: {
            exclude: ['updatedAt', 'createdAt'],
          },
        },
      ]
    })
    return user
  }
  async getUserByInn(inn){
    const user = await this.userRepository.findOne({
      where: {
        inn
      },
      include: [
        {
          model: this.roleRepository,
          attributes: {
            exclude: ['updatedAt', 'createdAt'],
          },
        },
      ]
    })
    return user
  }

  async getUserByFio(fullName: string) {
    const parts = String(fullName || '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    if (!parts.length) return null;
    const include = [
      {
        model: this.roleRepository,
        attributes: {
          exclude: ['updatedAt', 'createdAt'],
        },
      },
    ];
    const find = (where) => this.userRepository.findAll({ where, include });
    const lastName = parts[0];
    const firstName = parts.slice(1).join(' ');
    const attempts = [];
    if (parts.length >= 2) {
      attempts.push(
        find({
          lastName: { [Op.iLike]: lastName },
          firstName: {
            [Op.or]: [
              { [Op.iLike]: firstName },
              { [Op.iLike]: `${parts[1]}%` },
            ],
          },
        }),
        find({
          lastName: { [Op.iLike]: parts[1] },
          firstName: { [Op.iLike]: `${lastName}%` },
        }),
      );
    }
    attempts.push(
      find({ lastName: { [Op.iLike]: lastName } }),
      find({ firstName: { [Op.iLike]: `%${lastName}%` } }),
    );
    for (const request of attempts) {
      const users = await request;
      if (users.length === 1) return users[0];
    }
    return null;
  }

  async getUserByInnLoose(inn: string) {
    const digits = String(inn || '').replace(/\D/g, '');
    if (!digits) return null;
    return this.userRepository.findOne({
      where: {
        [Op.or]: [
          { inn },
          { inn: { [Op.iLike]: `%${digits}%` } },
          { inn: { [Op.iLike]: `${digits}%` } },
        ],
      },
      include: [
        {
          model: this.roleRepository,
          attributes: {
            exclude: ['updatedAt', 'createdAt'],
          },
        },
      ],
    });
  }
}
