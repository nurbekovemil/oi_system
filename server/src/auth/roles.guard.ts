import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles-auth.decorator';
import { assertPasswordChangeAllowed, hasRole, readBearerUser } from './access';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private jwtService: JwtService, private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles) {
      return true;
    }
    const req = context.switchToHttp().getRequest();
    // Guard может сработать раньше JwtAuthGuard, поэтому проверяем токен сами
    const user = req.user || readBearerUser(req, this.jwtService);
    if (!user) {
      throw new UnauthorizedException({
        message: 'Пользователь не авторизован',
      });
    }
    assertPasswordChangeAllowed(user, context, this.reflector);
    req.user = user;
    if (!hasRole(user, ...requiredRoles)) {
      throw new HttpException('Нет доступа', HttpStatus.FORBIDDEN);
    }
    return true;
  }
}
