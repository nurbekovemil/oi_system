import { HttpException, HttpStatus } from '@nestjs/common';
import { randomInt } from 'crypto';

// Значения читаются при каждом обращении: .env подгружает ConfigModule,
// а он инициализируется позже, чем импортируется этот файл.
const envNumber = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const passwordPolicy = {
  // Сколько неудачных попыток подряд допускается до временной блокировки
  get maxFailedAttempts() {
    return envNumber('LOGIN_MAX_ATTEMPTS', 5);
  },
  // На сколько минут блокируется учётная запись
  get lockMinutes() {
    return envNumber('LOGIN_LOCK_MINUTES', 15);
  },
  // Через сколько дней пароль нужно сменить (вход по логину и паролю)
  get maxAgeDays() {
    return envNumber('PASSWORD_MAX_AGE_DAYS', 30);
  },
  // Сколько часов действует временный пароль, выданный администратором
  get tempPasswordTtlHours() {
    return envNumber('TEMP_PASSWORD_TTL_HOURS', 72);
  },
  bcryptRounds: 12,
  minLength: 8,
  maxLength: 128,
};

export type PasswordChangeReason = 'temporary' | 'expired';

// Ошибка с машинным кодом, чтобы клиент мог отличить её от прочих
export const passwordError = (
  message: string,
  status: HttpStatus,
  code?: string,
) => new HttpException({ statusCode: status, message, code }, status);

export const LOCKED_CODE = 'ACCOUNT_LOCKED';
export const PASSWORD_CHANGE_REQUIRED_CODE = 'PASSWORD_CHANGE_REQUIRED';

export function lockMessage(lockedUntil: Date) {
  const minutes = Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - Date.now()) / 60000),
  );
  return `Учётная запись временно заблокирована из-за неудачных попыток входа. Повторите через ${minutes} мин. или обратитесь к администратору.`;
}

export function isLocked(user: { lockedUntil?: Date | null }) {
  return Boolean(
    user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now(),
  );
}

export function isPasswordExpired(user: { passwordChangedAt?: Date | null }) {
  if (!user.passwordChangedAt) return true;
  const age = Date.now() - new Date(user.passwordChangedAt).getTime();
  return age > passwordPolicy.maxAgeDays * 24 * 60 * 60 * 1000;
}

export function isTempPasswordExpired(user: {
  mustChangePassword?: boolean;
  passwordChangedAt?: Date | null;
}) {
  if (!user.mustChangePassword || !user.passwordChangedAt) return false;
  const age = Date.now() - new Date(user.passwordChangedAt).getTime();
  return age > passwordPolicy.tempPasswordTtlHours * 60 * 60 * 1000;
}

// Возвращает текст ошибки или null, если пароль подходит
export function validatePasswordStrength(password: unknown): string | null {
  const value = typeof password === 'string' ? password : '';
  if (value.length < passwordPolicy.minLength) {
    return `Пароль должен содержать не менее ${passwordPolicy.minLength} символов`;
  }
  if (value.length > passwordPolicy.maxLength) {
    return `Пароль должен быть не длиннее ${passwordPolicy.maxLength} символов`;
  }
  if (/\s/.test(value)) {
    return 'Пароль не должен содержать пробелы';
  }
  if (!/[A-Za-zА-Яа-яЁё]/.test(value) || !/\d/.test(value)) {
    return 'Пароль должен содержать буквы и цифры';
  }
  return null;
}

// Одноразовый пароль для входа и последующей смены. Без похожих символов (0/O, 1/l/I).
export function generateTempPassword(length = 12) {
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = lower + upper + digits;
  const pick = (chars: string) => chars[randomInt(chars.length)];
  const chars = [pick(lower), pick(upper), pick(digits)];
  while (chars.length < length) chars.push(pick(all));
  // Перемешиваем (Фишер — Йетс), чтобы обязательные символы не стояли в начале
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
