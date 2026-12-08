import { Injectable, NestMiddleware } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NextFunction, Request, Response } from 'express';
import { readBearerUser } from 'src/auth/access';
import { AuditService } from 'src/audit/audit.service';
import { RATE_LIMIT_RULES, RateLimitRule } from './rate-limit.rules';
import { RateLimitService } from './rate-limit.service';

// Защита от потока запросов: считает запросы по IP / пользователю в окне времени
// и отвечает 429, если превышен любой из лимитов (rate-limit.rules.ts).
// Внешний слой защиты — limit_req в nginx. Снять ограничение может администратор
// (вкладка «Блокировки» в журнале действий).
@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  constructor(
    private jwtService: JwtService,
    private auditService: AuditService,
    private rateLimitService: RateLimitService,
  ) {}

  private get enabled() {
    return process.env.RATE_LIMIT_ENABLED !== 'false';
  }

  // IP, которым лимиты не нужны (например, сервер сайта kse.kg), через запятую
  private get allowlist() {
    return String(process.env.RATE_LIMIT_ALLOWLIST || '')
      .split(',')
      .map((ip) => ip.trim())
      .filter(Boolean);
  }

  private path(req: Request) {
    return String(req.originalUrl || req.url || '')
      .split('?')[0]
      .replace(/^\/api(?=\/)/, '');
  }

  private ruleApplies(rule: RateLimitRule, req: Request, path: string) {
    if (rule.methods && !rule.methods.includes(req.method)) return false;
    if (
      rule.contentType &&
      !rule.contentType.test(String(req.headers['content-type'] || ''))
    ) {
      return false;
    }
    return rule.pattern.test(path);
  }

  private subject(rule: RateLimitRule, req: Request, ip: string, userId?: number) {
    if (rule.key === 'ip') return `ip:${ip}`;
    if (rule.key === 'user') return userId ? `user:${userId}` : `ip:${ip}`;
    const value = String((req.body as any)?.[rule.key.body] ?? '')
      .replace(/\s/g, '')
      .slice(0, 50);
    return value ? `${rule.key.body}:${value}` : null;
  }

  use(req: Request, res: Response, next: NextFunction) {
    if (!this.enabled || req.method === 'OPTIONS') return next();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (this.allowlist.includes(ip)) return next();

    const path = this.path(req);
    const user = readBearerUser(req, this.jwtService);
    const matches = RATE_LIMIT_RULES.filter((rule) =>
      this.ruleApplies(rule, req, path),
    )
      .map((rule) => ({ rule, subject: this.subject(rule, req, ip, user?.userId) }))
      .filter((match) => match.subject);

    const { blocked, tightest } = this.rateLimitService.hit(matches);

    if (!blocked) {
      if (tightest) {
        res.setHeader('X-RateLimit-Limit', tightest.rule.limit);
        res.setHeader('X-RateLimit-Remaining', Math.max(tightest.remaining, 0));
      }
      return next();
    }

    const { rule, counter, retryAfter } = blocked;
    // В журнал пишем только первое срабатывание за окно, чтобы поток запросов
    // не превратился в поток записей в БД
    if (!counter.reported) {
      counter.reported = true;
      this.report(req, path, ip, user, rule, counter.subject, retryAfter);
    }
    res.setHeader('Retry-After', retryAfter);
    res.setHeader('X-RateLimit-Limit', rule.limit);
    res.setHeader('X-RateLimit-Remaining', 0);
    res.status(429).json({
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: `${rule.message || 'Слишком много запросов'}. Повторите через ${
        retryAfter >= 60 ? `${Math.ceil(retryAfter / 60)} мин.` : `${retryAfter} сек.`
      }`,
    });
  }

  private async report(
    req: Request,
    path: string,
    ip: string,
    user,
    rule: RateLimitRule,
    subject: string,
    retryAfter: number,
  ) {
    const info = await this.auditService
      .userInfo(user?.userId, user?.companyId)
      .catch(() => ({} as any));
    await this.auditService.record({
      userId: user?.userId,
      companyId: user?.companyId,
      login: info.login,
      userName: info.userName,
      companyName: info.companyName,
      method: req.method,
      path: path.slice(0, 500),
      category: 'security',
      action: `Превышен лимит запросов (${rule.name}: ${rule.limit} за ${rule.windowSec} сек.)`,
      statusCode: 429,
      success: false,
      error: `Ограничено (${subject}) на ${retryAfter} сек.`,
      body: { subject, rule: rule.name },
      ip,
      userAgent: this.auditService.text(req.headers['user-agent'], 500),
    });
  }
}
