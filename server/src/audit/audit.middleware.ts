import { Injectable, NestMiddleware } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NextFunction, Request, Response } from 'express';
import { readBearerUser } from 'src/auth/access';
import { AuditService } from './audit.service';
import { describeRequest } from './audit-actions';

const AUDITED_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

// Ответ сервера с ошибкой: достаём человекочитаемое сообщение
const errorMessage = (body: any): string | undefined => {
  if (!body) return undefined;
  if (typeof body === 'string') return body;
  const message = body.message ?? body.error;
  if (Array.isArray(message)) return message.join('; ');
  if (typeof message === 'string') return message;
  if (message && typeof message === 'object') {
    return message.message || message.errorMessage || JSON.stringify(message);
  }
  return undefined;
};

// Записывает в журнал каждый изменяющий запрос — и успешный, и отклонённый
// (неверный пароль, нет прав, ошибка проверки). Запись делается после ответа
// и не задерживает его.
@Injectable()
export class AuditMiddleware implements NestMiddleware {
  constructor(
    private auditService: AuditService,
    private jwtService: JwtService,
  ) {}

  use(req: Request, res: Response, next: NextFunction) {
    if (!AUDITED_METHODS.includes(req.method)) return next();

    const startedAt = Date.now();
    // Запоминаем тело ответа: из него берём текст ошибки и номер созданного объекта
    const originalJson = res.json.bind(res);
    res.json = (body?: any) => {
      res.locals.auditResponse = body;
      return originalJson(body);
    };
    const originalSend = res.send.bind(res);
    res.send = (body?: any) => {
      if (res.locals.auditResponse === undefined) {
        res.locals.auditResponse = body;
      }
      return originalSend(body);
    };

    res.on('finish', () => {
      this.write(req, res, Date.now() - startedAt).catch(() => undefined);
    });
    next();
  }

  // Служебные пояснения обработчика (например, что не совпало в сертификате)
  private withExtra(body: object | undefined, extra: unknown) {
    if (!extra || typeof extra !== 'object') return body;
    return { ...(body || {}), ...extra };
  }

  private async write(req: Request, res: Response, durationMs: number) {
    const anyReq = req as any;
    const path = String(req.originalUrl || req.url || '')
      .split('?')[0]
      .replace(/^\/api(?=\/)/, '')
      .slice(0, 500);
    const response = res.locals.auditResponse;
    const statusCode = res.statusCode;
    const success = statusCode < 400;

    // Пользователь: из guard, из токена (если guard отклонил запрос) или из ответа на вход
    const tokenUser = anyReq.user || readBearerUser(req, this.jwtService);
    let userId: number | undefined = tokenUser?.userId;
    let companyId: number | undefined = tokenUser?.companyId;
    let roles = tokenUser?.roles;
    if (!userId && response?.user?.id) {
      userId = response.user.id;
      companyId = response.user.companyId;
      roles = response.user.roles;
    }
    const info = await this.auditService.userInfo(userId, companyId);
    const attemptedLogin =
      !userId && typeof req.body?.login === 'string' ? req.body.login : undefined;

    const described = describeRequest(
      req.method,
      path,
      req.body,
      Boolean(anyReq.file),
      response,
    );

    await this.auditService.record({
      userId,
      companyId,
      login: this.auditService.text(info.login || attemptedLogin, 200),
      userName: this.auditService.text(info.userName, 200),
      companyName: this.auditService.text(info.companyName, 500),
      roles: Array.isArray(roles)
        ? roles.map((role) => role?.title).filter(Boolean).join(', ')
        : undefined,
      method: req.method,
      path,
      ...described,
      statusCode,
      success,
      error: success ? undefined : this.auditService.text(errorMessage(response)),
      durationMs,
      body: this.withExtra(
        this.auditService.sanitizeBody(req.body, anyReq.file),
        res.locals.auditExtra,
      ),
      // req.ip учитывает X-Forwarded-For только от доверенного прокси (trust proxy в main.ts)
      ip: this.auditService.text(req.ip, 100),
      userAgent: this.auditService.text(req.headers['user-agent'], 500),
    });
  }
}
