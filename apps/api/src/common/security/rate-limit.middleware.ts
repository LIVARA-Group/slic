import { createHash } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  type NestMiddleware,
  ServiceUnavailableException,
} from '@nestjs/common';
import { type Database, rateLimitBuckets } from '@repo/database';
import { lt, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { DRIZZLE } from '../../database/database.constants.js';

const WINDOW_MS = 60_000;
const LIMIT = 30;
const BUCKET_RETENTION_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAt = 0;

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async use(request: Request, response: Response, next: NextFunction): Promise<void> {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      next();
      return;
    }

    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS);
    const keyHash = createHash('sha256')
      .update(`${request.ip ?? 'unknown'}:${request.path}`)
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

      const remaining = Math.max(0, LIMIT - (bucket?.count ?? LIMIT));
      const resetAt = Math.ceil((windowStart.getTime() + WINDOW_MS) / 1000);
      response.setHeader('RateLimit-Limit', String(LIMIT));
      response.setHeader('RateLimit-Remaining', String(remaining));
      response.setHeader('RateLimit-Reset', String(resetAt));
      if ((bucket?.count ?? LIMIT) > LIMIT) {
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
      next();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // Fail closed: auth endpoints depend on the database anyway, and silently bypassing
      // a configured abuse-control when PostgreSQL is unavailable would be unsafe.
      throw new ServiceUnavailableException('Request protection is temporarily unavailable');
    }
  }
}
