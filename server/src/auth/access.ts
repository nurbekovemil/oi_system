import { ExecutionContext, HttpStatus, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  PASSWORD_CHANGE_REQUIRED_CODE,
  passwordError,
} from './password-policy';

export const STAFF_ROLES = ['ADMIN', 'MODERATOR'];

type RoleLike = { title?: string };
type UserLike = { roles?: RoleLike[] } | null | undefined;

export const hasRole = (user: UserLike, ...titles: string[]) =>
  Boolean(user?.roles?.some((role) => titles.includes(role?.title)));

// Сотрудник биржи: видит и обрабатывает документы всех компаний
export const isStaff = (user: UserLike) => hasRole(user, ...STAFF_ROLES);
export const isAdmin = (user: UserLike) => hasRole(user, 'ADMIN');

// Эндпоинт доступен, даже если пользователь ещё не сменил временный/устаревший пароль
export const ALLOW_PASSWORD_CHANGE_KEY = 'allowPasswordChange';
export const AllowPasswordChange = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_KEY, true);

// Достаёт и проверяет access-токен из заголовка Authorization. null — токена нет или он невалиден.
export function readBearerUser(req, jwtService: JwtService) {
  const header = req?.headers?.authorization;
  if (typeof header !== 'string') return null;
  const [bearer, token] = header.split(' ');
  if (bearer !== 'Bearer' || !token) return null;
  try {
    return jwtService.verify(token, {
      secret: process.env.JWT_ACCESS_SECRET,
    });
  } catch {
    return null;
  }
}

// Пока пароль не сменён, пускаем только на эндпоинты, помеченные @AllowPasswordChange()
export function assertPasswordChangeAllowed(
  user,
  context: ExecutionContext,
  reflector: Reflector,
) {
  if (!user?.pwdChange) return;
  const allowed = reflector.getAllAndOverride<boolean>(
    ALLOW_PASSWORD_CHANGE_KEY,
    [context.getHandler(), context.getClass()],
  );
  if (!allowed) {
    throw passwordError(
      'Необходимо сменить пароль',
      HttpStatus.FORBIDDEN,
      PASSWORD_CHANGE_REQUIRED_CODE,
    );
  }
}
