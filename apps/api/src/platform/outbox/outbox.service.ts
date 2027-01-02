import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Database, outbox } from '@repo/database';
import { and, eq, isNull, lt, lte, sql } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';
import type { Db } from '../database/database.types.js';

/** Payloads hold identifiers only. Secrets such as email tokens are created at delivery time. */
export interface Jobs {
  'email.verification': { accountId: string };
  'email.notice': { to: string; message: string };
}

const MAX_ATTEMPTS = 8;
const LEASE_MS = 60_000;

type Handler<K extends keyof Jobs> = (payload: Jobs[K]) => Promise<void>;

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private readonly handlers = new Map<string, Handler<keyof Jobs>>();

  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  /** Pass the transaction that changes the data: the job exists only if the change commits. */
  async enqueue<K extends keyof Jobs>(db: Db, type: K, payload: Jobs[K]): Promise<void> {
    await db.insert(outbox).values({ type, payload: { ...payload } });
  }

  register<K extends keyof Jobs>(type: K, handler: Handler<K>): void {
    this.handlers.set(type, handler as unknown as Handler<keyof Jobs>);
  }

  async processDue(limit = 20): Promise<number> {
    // Claim with a lease, then deliver outside the transaction so no row stays locked.
    const jobs = await this.database.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(outbox)
        .where(
          and(
            isNull(outbox.processedAt),
            // Database clock: a job inserted a microsecond ago is already due.
            lte(outbox.availableAt, sql`now()`),
            lt(outbox.attempts, MAX_ATTEMPTS),
          ),
        )
        .orderBy(outbox.availableAt)
        .limit(limit)
        .for('update', { skipLocked: true });
      for (const job of due) {
        await tx
          .update(outbox)
          .set({ attempts: job.attempts + 1, availableAt: new Date(Date.now() + LEASE_MS) })
          .where(eq(outbox.id, job.id));
      }
      return due;
    });

    for (const job of jobs) {
      try {
        const handler = this.handlers.get(job.type);
        if (!handler) throw new Error(`No handler for ${job.type}`);
        await handler(job.payload as unknown as Jobs[keyof Jobs]);
        await this.database
          .update(outbox)
          .set({ processedAt: new Date(), payload: {} })
          .where(eq(outbox.id, job.id));
      } catch (error) {
        this.logger.error(`Job ${job.id} (${job.type}) failed: ${String(error)}`);
        await this.database
          .update(outbox)
          .set({
            lastError: String(error).slice(0, 500),
            availableAt: new Date(Date.now() + 2 ** job.attempts * 30_000),
          })
          .where(eq(outbox.id, job.id));
      }
    }
    return jobs.length;
  }
}
