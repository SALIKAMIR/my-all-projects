import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapPlatformSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('audit_logs')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('tenant_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)'),
      db.schema.createTableColumn('branch_id', 'varchar(255)'),
      db.schema.createTableColumn('user_id', 'varchar(255)'),
      db.schema.createTableColumn('action', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('resource', 'varchar(120)'),
      db.schema.createTableColumn('resource_id', 'varchar(255)'),
      db.schema.createTableColumn('actor_role', 'varchar(120)'),
      db.schema.createTableColumn('ip_address', 'varchar(45)'),
      db.schema.createTableColumn('user_agent', 'text'),
      db.schema.createTableColumn('details', 'jsonb'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('audit_logs_tenant_idx')
    .on('audit_logs')
    .columns(['tenant_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('audit_logs_organization_idx')
    .on('audit_logs')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('audit_logs_action_idx')
    .on('audit_logs')
    .columns(['action'])
    .execute();

  await db.schema
    .createIndexIfNotExists('audit_logs_created_at_idx')
    .on('audit_logs')
    .columns(['created_at'])
    .execute();

  await db.schema
    .createIndexIfNotExists('audit_logs_tenant_action_created_idx')
    .on('audit_logs')
    .columns(['tenant_id', 'action', 'created_at'])
    .execute();
}
