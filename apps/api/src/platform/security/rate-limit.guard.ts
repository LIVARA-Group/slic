import { createHash } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  ServiceUnavailableException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Database, rateLimitBuckets } from '@repo/database';
import { lt, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { AppConfig } from '../config/app-config.js';
import { clientIp } from '../http/client-ip.js';
import { DRIZZLE } from '../database/database.constants.js';

const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 30;
const BUCKET_RETENTION_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAt = 0;

interface Rule {
  name: string;
  limit: number;
}
const RATE_LIMIT = 'rateLimit';
export const RateLimit = (name: string, limit: number) => SetMetadata(RATE_LIMIT, { name, limit });

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly reflector: Reflector,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const custom = this.reflector.get<Rule | undefined>(RATE_LIMIT, context.getHandler());
    if (!custom && ['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;

    // Keyed by the matched handler, so URL spelling cannot create a new bucket.
    const rule = custom ?? {
      name: `${context.getClass().name}.${context.getHandler().name}`,
      limit: DEFAULT_LIMIT,
    };

    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS);
    const keyHash = createHash('sha256')
      .update(`${clientIp(request, this.config.isProduction) ?? 'unknown'}:${rule.name}`)
      .digest('hex');

    try {
      const [bucket] = await this.database
        .insert(rateLimitBuckets)
        .values({ keyHash, windowStart, count: 1 })
        .onConflictDoUpdate({
          target: rateLimitBuckets.keyHash,
          set: {
            windowStart,
            count: sql`CASE WHEN ${rateLimitBuckets.windowStart} = ${windowStart} THEN ${rateLimitBuckets.count} + 1 ELSE 1 END`,
            updatedAt: now,
          },
        })
        .returning({ count: rateLimitBuckets.count });

      const remaining = Math.max(0, rule.limit - (bucket?.count ?? rule.limit));
      const resetAt = Math.ceil((windowStart.getTime() + WINDOW_MS) / 1000);
      response.setHeader('RateLimit-Limit', String(rule.limit));
      response.setHeader('RateLimit-Remaining', String(remaining));
      response.setHeader('RateLimit-Reset', String(resetAt));
      if ((bucket?.count ?? rule.limit) > rule.limit) {
        response.setHeader(
          'Retry-After',
          String(Math.max(1, resetAt - Math.ceil(now.getTime() / 1000))),
        );
        throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
      }
      if (now.getTime() - lastCleanupAt >= CLEANUP_INTERVAL_MS) {
        lastCleanupAt = now.getTime();
        void this.database
          .delete(rateLimitBuckets)
          .where(lt(rateLimitBuckets.updatedAt, new Date(now.getTime() - BUCKET_RETENTION_MS)))
          .catch(() => {
            // Stale-bucket cleanup is best effort; the active counter above remains enforced.
          });
      }
      return true;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // Fail closed: auth endpoints depend on the database anyway, and silently bypassing
      // a configured abuse-control when PostgreSQL is unavailable would be unsafe.
      throw new ServiceUnavailableException('Request protection is temporarily unavailable');
    }
  }
}
