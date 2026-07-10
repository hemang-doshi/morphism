import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const systemState = sqliteTable('system_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  status: text('status', { enum: ['queued', 'running', 'completed', 'failed', 'cancelled'] })
    .notNull()
    .default('queued'),
  payload: text('payload').notNull(),
  progress: integer('progress').notNull().default(0),
  cancellationRequested: integer('cancellation_requested', { mode: 'boolean' })
    .notNull()
    .default(false),
  traceId: text('trace_id').notNull(),
  error: text('error'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
