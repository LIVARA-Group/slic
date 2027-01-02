import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { accounts } from '../auth/accounts.schema.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuidv7PrimaryKey(),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_events_account_idx').on(table.accountId, table.createdAt),
    index('audit_events_created_idx').on(table.createdAt),
  ],
);
