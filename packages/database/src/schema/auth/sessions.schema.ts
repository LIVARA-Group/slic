import { index, inet, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { bytea } from '../utils/bytea.js';
import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';
import { accounts } from './accounts.schema.js';
import { passkeys } from './passkeys.schema.js';

export const sessionTypeEnum = pgEnum('session_type', ['authenticated', 'recovery']);

export const sessions = pgTable(
  'sessions',
  {
    id: uuidv7PrimaryKey(),

    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),

    tokenHash: bytea('token_hash').notNull().unique(),

    type: sessionTypeEnum('type').notNull().default('authenticated'),

    userAgent: text('user_agent'),

    ipAddress: inet('ip_address'),

    location: jsonb('location').$type<{
      country: string | null;
      countryCode: string | null;
      city: string | null;
    }>(),

    passkeyId: uuid('passkey_id').references(() => passkeys.id, {
      onDelete: 'set null',
    }),

    reauthenticatedAt: timestamp('reauthenticated_at', {
      withTimezone: true,
    }),

    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),

    revokedAt: timestamp('revoked_at', {
      withTimezone: true,
      mode: 'date',
    }),

    ...timestamps(),
  },
  (table) => [
    index('sessions_account_id_idx').on(table.accountId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export type Session = typeof sessions.$inferSelect;
export type CreateSession = typeof sessions.$inferInsert;
