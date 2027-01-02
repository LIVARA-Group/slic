import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { bytea } from '../utils/bytea.js';

import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';
import { accounts } from './accounts.schema.js';

export const passkeys = pgTable(
  'passkeys',
  {
    id: uuidv7PrimaryKey(),

    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),

    credentialId: text('credential_id').notNull(),

    publicKey: bytea('public_key').notNull(),

    counter: bigint('counter', { mode: 'number' }).notNull().default(0),

    transports: jsonb('transports').$type<string[]>().notNull().default([]),

    deviceType: text('device_type'),

    backedUp: boolean('backed_up').notNull().default(false),

    name: varchar('name', { length: 100 }),

    lastUsedAt: timestamp('last_used_at', {
      withTimezone: true,
      mode: 'date',
    }),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),

    ...timestamps(),
  },
  (table) => [
    index('passkeys_account_id_idx').on(table.accountId),
    uniqueIndex('passkeys_credential_active_uq')
      .on(table.credentialId)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export type Passkey = typeof passkeys.$inferSelect;
export type CreatePasskey = typeof passkeys.$inferInsert;
