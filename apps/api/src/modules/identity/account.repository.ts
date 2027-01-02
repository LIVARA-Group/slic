import { Inject, Injectable } from '@nestjs/common';
import { type Account, accounts, type CreateAccount, type Database } from '@repo/database';
import { eq, or, sql } from 'drizzle-orm';
import { DRIZZLE } from '../../platform/database/database.constants.js';
import type { Db } from '../../platform/database/database.types.js';

const byUsername = (username: string) => sql`lower(${accounts.username}) = lower(${username})`;

/** The account table is the one thing both `auth` and `accounts` need, so it sits below both. */
@Injectable()
export class AccountRepository {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async findById(id: Account['id'], db: Db = this.database) {
    const [account] = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
    return account;
  }

  async findByUsername(username: string) {
    const [account] = await this.database
      .select()
      .from(accounts)
      .where(byUsername(username))
      .limit(1);
    return account;
  }

  async isTaken(username: string, email: string): Promise<boolean> {
    const rows = await this.database
      .select({ id: accounts.id })
      .from(accounts)
      .where(or(byUsername(username), eq(accounts.email, email)))
      .limit(1);
    return rows.length > 0;
  }

  async insert(db: Db, values: CreateAccount): Promise<void> {
    await db.insert(accounts).values(values);
  }

  async update(db: Db, id: Account['id'], values: Partial<CreateAccount>): Promise<void> {
    await db.update(accounts).set(values).where(eq(accounts.id, id));
  }

  async delete(db: Db, id: Account['id']): Promise<void> {
    await db.delete(accounts).where(eq(accounts.id, id));
  }
}
