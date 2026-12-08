import { CompaniesService } from './../companies/companies.service';
import { TokenService } from './../token/token.service';
import { LoginDto } from './dto/login.dto';
import { UsersService } from '../users/users.service';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'crypto';
import { InjectModel } from '@nestjs/sequelize';
import { RutokenDto } from './dto/rutoken.dto';
import { EdsDto } from './dto/eds.dto';
import { LoginTokenDto } from './dto/login-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { TokenChallenge } from './entities/token-challenge.entity';
import axios from 'axios';
import { cdsHttpsAgent } from '../eds/cds-https.agent';
import { User } from '../users/entities/user.entity';
import { AuthMethod } from '../token/dto/create-token.dto';
import {
  LOCKED_CODE,
  PasswordChangeReason,
  isLocked,
  isPasswordExpired,
  isTempPasswordExpired,
  lockMessage,
  passwordError,
  passwordPolicy,
  validatePasswordStrength,
} from './password-policy';

const TOKEN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const INVALID_CREDENTIALS = 'Неверный логин или пароль';
// Хэш-заглушка: сравниваем с ним, когда логина нет, чтобы время ответа не выдавало,
// существует ли пользователь
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(TokenChallenge)
    private tokenChallengeRepository: typeof TokenChallenge,
    private UsersService: UsersService,
    private CompaniesService: CompaniesService,
    private TokenService: TokenService,
  ) {}

  async login(loginDto: LoginDto) {
    const login = String(loginDto?.login ?? '').trim();
    const password = String(loginDto?.password ?? '');
    if (!login || !password) {
      throw new BadRequestException(INVALID_CREDENTIALS);
    }
    const user = await this.UsersService.getUserByLogin(login);
    if (!user) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw new BadRequestException(INVALID_CREDENTIALS);
    }
    this.assertNotLocked(user);
    const valid = await bcrypt.compare(password, user.password || DUMMY_HASH);
    if (!valid) {
      await this.registerFailedAttempt(user);
      throw new BadRequestException(INVALID_CREDENTIALS);
    }
    if (isTempPasswordExpired(user)) {
      throw new BadRequestException(
        'Срок действия временного пароля истёк. Обратитесь к администратору для повторного сброса.',
      );
    }
    await this.resetFailedAttempts(user);

    // Стандартный пароль из старой системы считаем временным
    const isDefaultPassword =
      (process.env.DEFAULT_PASS && password === process.env.DEFAULT_PASS) ||
      password === '123';
    const reason: PasswordChangeReason | null =
      isDefaultPassword || user.mustChangePassword
        ? 'temporary'
        : isPasswordExpired(user)
        ? 'expired'
        : null;
    return this.issueSession(user, 'password', reason);
  }

  async logout(refreshToken) {
    return await this.TokenService.removeToken(refreshToken);
  }

  async refresh(refreshToken) {
    if (!refreshToken) {
      throw new HttpException(
        'User is not authorized',
        HttpStatus.UNAUTHORIZED,
      );
    }
    const userData = await this.TokenService.validateRefreshToken(refreshToken);
    const tokenFromDB = await this.TokenService.findToken(refreshToken);
    if (!userData || !tokenFromDB) {
      throw new HttpException(
        'User is not authorized',
        HttpStatus.UNAUTHORIZED,
      );
    }
    const user = await this.UsersService.findUserByPk(userData.userId);
    if (!user) {
      await this.TokenService.removeToken(refreshToken);
      throw new HttpException(
        'User is not authorized',
        HttpStatus.UNAUTHORIZED,
      );
    }
    const authMethod: AuthMethod = userData.authMethod || 'password';
    // Требование сменить пароль переносится в новую сессию, пока пароль не сменён
    let reason: PasswordChangeReason | null = null;
    if (authMethod === 'password') {
      if (user.mustChangePassword || userData.pwdChange === 'temporary') {
        reason = 'temporary';
      } else if (isPasswordExpired(user)) {
        reason = 'expired';
      }
    }
    return this.issueSession(user, authMethod, reason);
  }

  // Смена пароля самим пользователем. Возвращает новую сессию без ограничения pwdChange.
  async changePassword(currentUser, dto: ChangePasswordDto) {
    const user = await this.UsersService.findUserByPk(currentUser.userId);
    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }
    this.assertNotLocked(user);
    const currentPassword = String(dto?.currentPassword ?? '');
    const newPassword = String(dto?.newPassword ?? '');
    if (
      !currentPassword ||
      !(await bcrypt.compare(currentPassword, user.password || DUMMY_HASH))
    ) {
      await this.registerFailedAttempt(user);
      throw new HttpException('Неверный текущий пароль', HttpStatus.BAD_REQUEST);
    }
    const weak = validatePasswordStrength(newPassword);
    if (weak) {
      throw new HttpException(weak, HttpStatus.BAD_REQUEST);
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      throw new HttpException(
        'Новый пароль должен отличаться от текущего',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      newPassword === '123' ||
      (process.env.DEFAULT_PASS && newPassword === process.env.DEFAULT_PASS)
    ) {
      throw new HttpException(
        'Нельзя использовать стандартный пароль',
        HttpStatus.BAD_REQUEST,
      );
    }
    user.password = await bcrypt.hash(newPassword, passwordPolicy.bcryptRounds);
    user.passwordChangedAt = new Date();
    user.mustChangePassword = false;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await user.save();
    // Старые сессии (в т.ч. на других устройствах) больше не действуют
    await this.TokenService.removeUserTokens(user.id);
    return this.issueSession(user, currentUser.authMethod || 'password', null);
  }

  async rutoken(rutokenDto: RutokenDto) {
    try {
      const company = await this.CompaniesService.getCompanyByInn(
        rutokenDto.company_inn,
      );
      if (!company) {
        throw new Error('ИНН компании не найдено');
      }
      const user = await this.UsersService.getUserByCompanyId(
        company.id,
        rutokenDto.user_inn,
      );
      if (!user) {
        throw new Error('ИНН пользователя не найдено');
      }
      this.assertNotLocked(user);
      return this.issueSession(user, 'rutoken', null);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }
  }

  async cloudEdsSendPinCode(edsDto: EdsDto) {
    const edsAccessToken = process.env.EDS_ACCESS_TOKEN;
    const url = 'https://cdsapi.srs.kg/api/get-pin-code';

    const user = await this.UsersService.getUserByInn(edsDto?.user_inn);
    if (!user) {
      throw new HttpException(
        'ИНН пользователя не найдено',
        HttpStatus.BAD_REQUEST,
      );
    }
    this.assertNotLocked(user);
    const company = await this.CompaniesService.findOne(user.companyId);
    if (!company) {
      throw new HttpException('Организация не найдено', HttpStatus.BAD_REQUEST);
    }
    try {
      const response = await axios.post(
        url,
        {
          personIdnp: edsDto.user_inn,
          organizationInn: company.inn,
          method: 'email',
        },
        {
          headers: {
            'Content-Type': 'application/json;charset=UTF-8',
            Authorization: `Bearer ${edsAccessToken}`,
          },
          httpsAgent: cdsHttpsAgent,
        },
      );
      return response.data;
    } catch (error) {
      throw new HttpException(
        this.cdsErrorMessage(error, 'Не удалось отправить ПИН-код'),
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async cloudEdsConfirmPinCode(edsDto: EdsDto) {
    const edsAccessToken = process.env.EDS_ACCESS_TOKEN;
    const url = 'https://cdsapi.srs.kg/api/account/auth';
    const user = await this.UsersService.getUserByInn(edsDto?.user_inn);
    if (!user) {
      throw new HttpException(
        'ИНН пользователя не найдено',
        HttpStatus.BAD_REQUEST,
      );
    }
    this.assertNotLocked(user);
    if (!String(edsDto?.pin ?? '').trim()) {
      throw new HttpException('Введите ПИН-код', HttpStatus.BAD_REQUEST);
    }
    const company = await this.CompaniesService.findOne(user.companyId);
    if (!company) {
      throw new HttpException('Организация не найдено', HttpStatus.BAD_REQUEST);
    }
    try {
      await axios.post(
        url,
        {
          personIdnp: edsDto.user_inn,
          organizationInn: company.inn,
          byPin: edsDto.pin,
        },
        {
          headers: {
            'Content-Type': 'application/json;charset=UTF-8',
            Authorization: `Bearer ${edsAccessToken}`,
          },
          httpsAgent: cdsHttpsAgent,
        },
      );
    } catch (error) {
      // Неверный ПИН (ответ 4xx от CDS) считаем неудачной попыткой входа
      const status = error?.response?.status;
      if (status >= 400 && status < 500) {
        await this.registerFailedAttempt(user);
      }
      throw new HttpException(
        this.cdsErrorMessage(error, 'Неверный ПИН-код'),
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.resetFailedAttempts(user);
    return this.issueSession(user, 'cloud-eds', null);
  }

  async createTokenChallenge() {
    const id = randomUUID();
    const nonce = randomBytes(32).toString('base64');
    await this.tokenChallengeRepository.create({
      id,
      nonce,
      expiresAt: new Date(Date.now() + TOKEN_CHALLENGE_TTL_MS),
    });
    return { challengeId: id, nonce };
  }

  async loginToken(dto: LoginTokenDto) {
    try {
      if (dto.tokenKind !== 'jacarta' && dto.tokenKind !== 'enotoken') {
        throw new Error('Неизвестный тип токена');
      }
      await this.consumeTokenChallenge(dto.challengeId, dto.signature);
      const user = await this.resolveTokenUser(dto);
      this.assertNotLocked(user);
      return this.issueSession(user, 'token', null);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        error.message || 'Ошибка входа по токену',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  // ---------- Блокировка после неудачных попыток ----------

  private assertNotLocked(user: User) {
    if (isLocked(user)) {
      throw passwordError(
        lockMessage(new Date(user.lockedUntil)),
        HttpStatus.TOO_MANY_REQUESTS,
        LOCKED_CODE,
      );
    }
  }

  private async registerFailedAttempt(user: User) {
    // Атомарный инкремент: параллельные запросы не «теряют» попытки
    await user.increment('failedLoginAttempts');
    await user.reload();
    if (user.failedLoginAttempts >= passwordPolicy.maxFailedAttempts) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = new Date(
        Date.now() + passwordPolicy.lockMinutes * 60 * 1000,
      );
      await user.save();
      // Заодно завершаем активные сессии: возможно, пароль подбирают
      await this.TokenService.removeUserTokens(user.id);
      throw passwordError(
        lockMessage(user.lockedUntil),
        HttpStatus.TOO_MANY_REQUESTS,
        LOCKED_CODE,
      );
    }
  }

  private async resetFailedAttempts(user: User) {
    if (user.failedLoginAttempts || user.lockedUntil) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      await user.save();
    }
  }

  private cdsErrorMessage(error, fallback: string) {
    const data = error?.response?.data;
    const message =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.errorMessage === 'string' && data.errorMessage) ||
      (typeof data === 'string' && data.length < 300 && data);
    return message || fallback;
  }

  // ---------- Вход по токену ----------

  private async consumeTokenChallenge(challengeId: string, signature: string) {
    if (!challengeId || !String(signature || '').trim()) {
      throw new Error('Подпись challenge не получена');
    }
    const challenge = await this.tokenChallengeRepository.findByPk(challengeId);
    if (!challenge) {
      throw new Error('Challenge не найден');
    }
    if (challenge.usedAt) {
      throw new Error('Challenge уже использован');
    }
    if (challenge.expiresAt.getTime() < Date.now()) {
      throw new Error('Challenge истёк, повторите вход');
    }
    challenge.usedAt = new Date();
    await challenge.save();
  }

  private digits(value: unknown) {
    return String(value ?? '').replace(/\D/g, '');
  }

  private isValidInn(value: unknown) {
    const inn = this.digits(value);
    if (!inn || /^0+$/.test(inn) || /^(\d)\1+$/.test(inn)) return false;
    if (inn.length === 12) return false;
    return inn.length === 14 || inn.length === 10;
  }

  private async resolveTokenUser(dto: LoginTokenDto) {
    const userInn = this.digits(dto.user_inn);
    const companyInn = this.digits(dto.company_inn);
    if (!this.isValidInn(userInn)) {
      throw new Error('ПИН/ИНН пользователя не найден в сертификате');
    }

    if (!this.isValidInn(companyInn)) {
      throw new Error('ИНН компании не найден в сертификате');
    }
    const company =
      (await this.CompaniesService.getCompanyByInn(companyInn)) ||
      (await this.CompaniesService.getCompanyByInnLoose(companyInn));
    if (!company) {
      throw new Error('ИНН компании не найдено');
    }
    const user = await this.UsersService.getUserByCompanyId(
      company.id,
      userInn,
    );
    if (!user) {
      throw new Error('ИНН пользователя не найдено');
    }
    return user;
  }

  // ---------- Сессия ----------

  private async issueSession(
    user: User,
    authMethod: AuthMethod,
    pwdChange: PasswordChangeReason | null,
  ) {
    const tokens = await this.TokenService.generateToken({
      userId: user.id,
      companyId: user.companyId,
      roles: user.roles,
      authMethod,
      pwdChange,
    });
    await this.TokenService.saveToken(user.id, tokens.refreshToken);
    return {
      user: {
        id: user.id,
        login: user.login,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles,
        inn: user.inn,
        companyId: user.companyId,
        // Клиент по этому флагу отправляет на страницу смены пароля
        changePass: Boolean(pwdChange),
        changePassReason: pwdChange,
        passwordMaxAgeDays: passwordPolicy.maxAgeDays,
      },
      tokens,
    };
  }
}
