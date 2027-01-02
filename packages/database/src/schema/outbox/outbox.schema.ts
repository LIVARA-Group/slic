import { index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';

export const outbox = pgTable(
  'outbox',
  {
    id: uuidv7PrimaryKey(),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('outbox_due_idx').on(table.processedAt, table.availableAt)],
);
