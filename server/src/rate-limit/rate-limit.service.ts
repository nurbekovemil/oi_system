import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { RateLimitRule } from './rate-limit.rules';

interface Counter {
  rule: RateLimitRule;
  subject: string;
  count: number;
  resetAt: number;
  reported: boolean;
}

export interface HitResult {
  blocked?: { rule: RateLimitRule; counter: Counter; retryAfter: number };
  tightest?: { rule: RateLimitRule; remaining: number };
}

// Субъект ограничения: ip:1.2.3.4 | user:15 | user_inn:0123…
export type Subject = string;

// Счётчики запросов. Общие для middleware (считает и блокирует)
// и для админского API (показывает блокировки и снимает их).
// Хранятся в памяти процесса — подходит для одного экземпляра API.
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly counters = new Map<string, Counter>();
  private readonly cleanupTimer: NodeJS.Timeout;

  constructor() {
    this.cleanupTimer = setInterval(() => this.cleanup(), 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy() {
    clearInterval(this.cleanupTimer);
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, counter] of this.counters) {
      if (counter.resetAt <= now) this.counters.delete(key);
    }
  }

  // Учитывает запрос во всех подходящих правилах (subjects: правило → субъект)
  hit(matches: { rule: RateLimitRule; subject: Subject }[]): HitResult {
    const now = Date.now();
    const result: HitResult = {};
    for (const { rule, subject } of matches) {
      const mapKey = `${rule.name}|${subject}`;
      let counter = this.counters.get(mapKey);
      if (!counter || counter.resetAt <= now) {
        counter = {
          rule,
          subject,
          count: 0,
          resetAt: now + rule.windowSec * 1000,
          reported: false,
        };
        this.counters.set(mapKey, counter);
      }
      counter.count += 1;
      if (counter.count > rule.limit) {
        // Из нескольких превышенных лимитов сообщаем тот, что освободится позже
        if (!result.blocked || counter.resetAt > result.blocked.counter.resetAt) {
          result.blocked = {
            rule,
            counter,
            retryAfter: Math.max(1, Math.ceil((counter.resetAt - now) / 1000)),
          };
        }
      } else {
        const remaining = rule.limit - counter.count;
        if (!result.tightest || remaining < result.tightest.remaining) {
          result.tightest = { rule, remaining };
        }
      }
    }
    return result;
  }

  // Субъекты, которые сейчас упёрлись хотя бы в один лимит
  listBlocked() {
    const now = Date.now();
    const bySubject = new Map<
      Subject,
      { subject: Subject; until: number; rules: { name: string; limit: number; windowSec: number; count: number; resetAt: number }[] }
    >();
    for (const counter of this.counters.values()) {
      if (counter.resetAt <= now || counter.count <= counter.rule.limit) continue;
      const entry = bySubject.get(counter.subject) || {
        subject: counter.subject,
        until: 0,
        rules: [],
      };
      entry.until = Math.max(entry.until, counter.resetAt);
      entry.rules.push({
        name: counter.rule.name,
        limit: counter.rule.limit,
        windowSec: counter.rule.windowSec,
        count: counter.count,
        resetAt: counter.resetAt,
      });
      bySubject.set(counter.subject, entry);
    }
    return [...bySubject.values()].sort((a, b) => b.until - a.until);
  }

  // Снимает все ограничения субъекта (обнуляет его счётчики по всем правилам)
  release(subject: Subject) {
    let removed = 0;
    for (const [key, counter] of this.counters) {
      if (counter.subject === subject) {
        this.counters.delete(key);
        removed += 1;
      }
    }
    return removed;
  }
}
