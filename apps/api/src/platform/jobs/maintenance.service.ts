import { Inject, Injectable } from '@nestjs/common';
import {
  auditEvents,
  authChallenges,
  type Database,
  emailVerifications,
  outbox,
  rateLimitBuckets,
  registrationFlows,
  sessions,
} from '@repo/database';
import { isNotNull, lt, or } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';

const DAY = 24 * 60 * 60 * 1000;

/** Retention rules in one place. */
@Injectable()
export class MaintenanceService {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async cleanup(now = Date.now()): Promise<void> {
    const ago = (days: number) => new Date(now - days * DAY);
    const db = this.database;
    await db.delete(authChallenges).where(lt(authChallenges.expiresAt, ago(0)));
    await db.delete(registrationFlows).where(lt(registrationFlows.expiresAt, ago(0)));
    await db.delete(emailVerifications).where(lt(emailVerifications.expiresAt, ago(7)));
    await db.delete(rateLimitBuckets).where(lt(rateLimitBuckets.updatedAt, ago(1)));
    await db.delete(outbox).where(or(isNotNull(outbox.processedAt), lt(outbox.createdAt, ago(30))));
    // Sessions carry IP addresses: keep them 90 days after they end.
    await db
      .delete(sessions)
      .where(or(lt(sessions.expiresAt, ago(90)), lt(sessions.revokedAt, ago(90))));
    await db.delete(auditEvents).where(lt(auditEvents.createdAt, ago(365)));
  }
}
