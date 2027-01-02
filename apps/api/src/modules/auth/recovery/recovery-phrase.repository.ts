import { Inject, Injectable } from '@nestjs/common';
import { accountRecoveryPhrases as phrases, type Database } from '@repo/database';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { Db, Tx } from '../../../platform/database/database.types.js';

@Injectable()
export class RecoveryPhraseRepository {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async findByAccount(accountId: string) {
    const [row] = await this.database
      .select()
      .from(phrases)
      .where(eq(phrases.accountId, accountId))
      .limit(1);
    return row;
  }

  /** One-time use: only one concurrent request gets `true`. */
  async take(tx: Tx, accountId: string): Promise<boolean> {
    const rows = await tx
      .delete(phrases)
      .where(eq(phrases.accountId, accountId))
      .returning({ id: phrases.id });
    return rows.length > 0;
  }

  async remove(db: Db, accountId: string, id: string): Promise<boolean> {
    const rows = await db
      .delete(phrases)
      .where(and(eq(phrases.accountId, accountId), eq(phrases.id, id)))
      .returning({ id: phrases.id });
    return rows.length > 0;
  }
}
