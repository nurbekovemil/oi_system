import {
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { assertPasswordChangeAllowed, readBearerUser } from './access';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService, private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = readBearerUser(req, this.jwtService);
    if (!user) {
      throw new UnauthorizedException({ message: 'User not authorized' });
    }
    assertPasswordChangeAllowed(user, context, this.reflector);
    req.user = user;
    return true;
  }
}

// Для публичных эндпоинтов: если передан валидный токен — кладёт пользователя
// в req.user, иначе пропускает запрос анонимно.
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = readBearerUser(req, this.jwtService);
    // Пользователь с несменённым паролем считается анонимным
    req.user = user && !user.pwdChange ? user : null;
    return true;
  }
}
