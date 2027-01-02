import { Inject, Injectable } from '@nestjs/common';
import { type CreatePasskey, type Database, type Passkey, passkeys } from '@repo/database';
import { and, eq, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { Db, Tx } from '../../../platform/database/database.types.js';

const active = (...conditions: Parameters<typeof and>) =>
  and(isNull(passkeys.deletedAt), ...conditions);

@Injectable()
export class PasskeyRepository {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  listActive(accountId: string, db: Db = this.database): Promise<Passkey[]> {
    return db
      .select()
      .from(passkeys)
      .where(active(eq(passkeys.accountId, accountId)));
  }

  lockAll(tx: Tx, accountId: string): Promise<Passkey[]> {
    return tx
      .select()
      .from(passkeys)
      .where(active(eq(passkeys.accountId, accountId)))
      .orderBy(passkeys.id)
      .for('update');
  }

  /** Locks the row. `accountId` is omitted only for discoverable sign-in. */
  async lockByCredentialId(tx: Tx, credentialId: string, accountId?: string | null) {
    const [passkey] = await tx
      .select()
      .from(passkeys)
      .where(
        active(
          eq(passkeys.credentialId, credentialId),
          accountId ? eq(passkeys.accountId, accountId) : undefined,
        ),
      )
      .limit(1)
      .for('update');
    return passkey;
  }

  async insert(db: Db, values: CreatePasskey): Promise<Passkey> {
    const [passkey] = await db.insert(passkeys).values(values).returning();
    if (!passkey) throw new Error('Passkey insert returned no row');
    return passkey;
  }

  async update(db: Db, id: string, values: Partial<CreatePasskey>): Promise<void> {
    await db.update(passkeys).set(values).where(eq(passkeys.id, id));
  }

  async rename(db: Db, accountId: string, id: string, name: string): Promise<boolean> {
    const rows = await db
      .update(passkeys)
      .set({ name })
      .where(active(eq(passkeys.id, id), eq(passkeys.accountId, accountId)))
      .returning({ id: passkeys.id });
    return rows.length > 0;
  }

  async removeAll(db: Db, accountId: string): Promise<void> {
    await db
      .update(passkeys)
      .set({ deletedAt: new Date() })
      .where(active(eq(passkeys.accountId, accountId)));
  }
}
