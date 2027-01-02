import { Inject, Injectable } from '@nestjs/common';
import { type CreateSession, type Database, type Session, sessions } from '@repo/database';
import { and, desc, eq, gt, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { Db } from '../../../platform/database/database.types.js';

const HISTORY_LIMIT = 50;
const active = (...conditions: Parameters<typeof and>) =>
  and(isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()), ...conditions);

@Injectable()
export class SessionRepository {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async insert(values: CreateSession, db: Db = this.database): Promise<Session> {
    const [session] = await db.insert(sessions).values(values).returning();
    if (!session) throw new Error('Failed to create session');
    return session;
  }

  async findActiveByTokenHash(tokenHash: Buffer): Promise<Session | null> {
    const [session] = await this.database
      .select()
      .from(sessions)
      .where(active(eq(sessions.tokenHash, tokenHash)))
      .limit(1);
    return session ?? null;
  }

  async findActive(accountId: string, id: string, db: Db = this.database) {
    const [session] = await db
      .select()
      .from(sessions)
      .where(active(eq(sessions.id, id), eq(sessions.accountId, accountId)))
      .limit(1)
      .for('update');
    return session;
  }

  listActive(accountId: string): Promise<Session[]> {
    return this.database
      .select()
      .from(sessions)
      .where(active(eq(sessions.accountId, accountId)))
      .orderBy(desc(sessions.createdAt));
  }

  listHistory(accountId: string): Promise<Session[]> {
    return this.database
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.accountId, accountId),
          or(isNotNull(sessions.revokedAt), lte(sessions.expiresAt, new Date())),
        ),
      )
      .orderBy(desc(sessions.createdAt))
      .limit(HISTORY_LIMIT);
  }

  async markReauthenticated(db: Db, id: string): Promise<void> {
    await db.update(sessions).set({ reauthenticatedAt: new Date() }).where(eq(sessions.id, id));
  }

  async revoke(
    where: { accountId?: string; id?: string; passkeyId?: string; tokenHash?: Buffer },
    db: Db = this.database,
  ): Promise<number> {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        active(
          where.accountId ? eq(sessions.accountId, where.accountId) : undefined,
          where.id ? eq(sessions.id, where.id) : undefined,
          where.passkeyId ? eq(sessions.passkeyId, where.passkeyId) : undefined,
          where.tokenHash ? eq(sessions.tokenHash, where.tokenHash) : undefined,
        ),
      )
      .returning({ id: sessions.id });
    return rows.length;
  }
}
