import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapNotificationsSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('notifications')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(60)', (c) => c.notNull()),
      db.schema.createTableColumn('channel', 'varchar(30)', (c) => c.notNull()),
      db.schema.createTableColumn('recipient_type', 'varchar(30)', (c) => c.notNull()),
      db.schema.createTableColumn('recipient_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('template_id', 'varchar(255)'),
      db.schema.createTableColumn('subject', 'text'),
      db.schema.createTableColumn('body', 'text', (c) => c.notNull()),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('scheduled_for', 'timestamptz'),
      db.schema.createTableColumn('provider_priority', 'jsonb'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('queued')),
      db.schema.createTableColumn('attempts', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('last_attempt_at', 'timestamptz'),
      db.schema.createTableColumn('last_error', 'text'),
      db.schema.createTableColumn('delivered_at', 'timestamptz'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('notifications_org_status_created_idx')
    .on('notifications')
    .columns(['organization_id', 'status', 'created_at'])
    .execute();

  await db.schema
    .createIndexIfNotExists('notifications_recipient_idx')
    .on('notifications')
    .columns(['recipient_type', 'recipient_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('notifications_scheduled_idx')
    .on('notifications')
    .columns(['status', 'scheduled_for'])
    .execute();

  // Notification delivery logs
  await db.schema
    .createTableIfNotExists('notification_delivery_logs')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('notification_id', 'varchar(255)', (c) => c.notNull().references('notifications.id').onDelete('cascade')),
      db.schema.createTableColumn('channel', 'varchar(30)', (c) => c.notNull()),
      db.schema.createTableColumn('provider', 'varchar(60)'),
      db.schema.createTableColumn('provider_reference', 'varchar(255)'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('attempted_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('response_code', 'int'),
      db.schema.createTableColumn('response_body', 'text'),
      db.schema.createTableColumn('error', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('notification_delivery_logs_notification_idx')
    .on('notification_delivery_logs')
    .columns(['notification_id'])
    .execute();

  // Notification templates
  await db.schema
    .createTableIfNotExists('notification_templates')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('channel', 'varchar(30)', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('subject', 'text'),
      db.schema.createTableColumn('body', 'text', (c) => c.notNull()),
      db.schema.createTableColumn('variables', 'jsonb'),
      db.schema.createTableColumn('is_default', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('notification_templates_org_channel_type_idx')
    .on('notification_templates')
    .columns(['organization_id', 'channel', 'type'])
    .execute();
}
