import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapApprovalsSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('approval_requests')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(60)', (c) => c.notNull()),
      db.schema.createTableColumn('title', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('requester_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('required_approver_count', 'int'),
      db.schema.createTableColumn('approved_count', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('rejected_at', 'timestamptz'),
      db.schema.createTableColumn('rejection_reason', 'text'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('approval_requests_org_status_idx')
    .on('approval_requests')
    .columns(['organization_id', 'status'])
    .execute();

  await db.schema
    .createIndexIfNotExists('approval_requests_type_idx')
    .on('approval_requests')
    .columns(['type'])
    .execute();

  await db.schema
    .createIndexIfNotExists('approval_requests_requester_idx')
    .on('approval_requests')
    .columns(['requester_id'])
    .execute();

  // Approval steps
  await db.schema
    .createTableIfNotExists('approval_steps')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('approval_request_id', 'varchar(255)', (c) => c.notNull().references('approval_requests.id').onDelete('cascade')),
      db.schema.createTableColumn('step_order', 'int', (c) => c.notNull()),
      db.schema.createTableColumn('approver_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('role_slug', 'varchar(120)'),
      db.schema.createTableColumn('branch_id', 'varchar(255)'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('comment', 'text'),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('rejected_by', 'varchar(255)'),
      db.schema.createTableColumn('rejected_at', 'timestamptz'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('approval_steps_request_idx')
    .on('approval_steps')
    .columns(['approval_request_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('approval_steps_approver_idx')
    .on('approval_steps')
    .columns(['approver_id'])
    .execute();
}
