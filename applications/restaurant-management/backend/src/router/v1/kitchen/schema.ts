import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapKitchenSchema() {
  const db = getDb();

  // Kitchen stations
  await db.schema
    .createTableIfNotExists('kitchen_stations')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('slug', 'varchar(120)'),
      db.schema.createTableColumn('type', 'varchar(120)', (c) => c.notNull().default('general')),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('color', 'varchar(20)'),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('is_active', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_stations_org_idx')
    .on('kitchen_stations')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_stations_org_slug_uidx')
    .on('kitchen_stations')
    .columns(['organization_id', 'slug'])
    .unique()
    .execute();

  // Kitchen order tickets
  await db.schema
    .createTableIfNotExists('kitchen_tickets')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('order_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('station_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('priority', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('ticket_number', 'varchar(50)'),
      db.schema.createTableColumn('quantity', 'int', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('special_instructions', 'text'),
      db.schema.createTableColumn('customer_name', 'varchar(255)'),
      db.schema.createTableColumn('table_number', 'varchar(50)'),
      db.schema.createTableColumn('estimated_ready_at', 'timestamptz'),
      db.schema.createTableColumn('started_at', 'timestamptz'),
      db.schema.createTableColumn('ready_at', 'timestamptz'),
      db.schema.createTableColumn('completed_at', 'timestamptz'),
      db.schema.createTableColumn('cancelled_at', 'timestamptz'),
      db.schema.createTableColumn('paused_at', 'timestamptz'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('started_by', 'varchar(255)'),
      db.schema.createTableColumn('completed_by', 'varchar(255)'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_tickets_station_status_idx')
    .on('kitchen_tickets')
    .columns(['station_id', 'status'])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_tickets_order_idx')
    .on('kitchen_tickets')
    .columns(['order_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_tickets_priority_idx')
    .on('kitchen_tickets')
    .columns(['priority', 'created_at'])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_tickets_pending_idx')
    .on('kitchen_tickets')
    .columns(['status', 'created_at'])
    .execute();

  // Kitchen ticket items (item-wise preparation status)
  await db.schema
    .createTableIfNotExists('kitchen_ticket_items')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('kitchen_ticket_id', 'varchar(255)', (c) => c.notNull().references('kitchen_tickets.id').onDelete('cascade')),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'int', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('unit_price', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('price', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('variant_id', 'varchar(255)'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('special_instructions', 'text'),
      db.schema.createTableColumn('prepared_at', 'timestamptz'),
      db.schema.createTableColumn('prepared_by', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_ticket_items_ticket_idx')
    .on('kitchen_ticket_items')
    .columns(['kitchen_ticket_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_ticket_items_menu_item_idx')
    .on('kitchen_ticket_items')
    .columns(['menu_item_id'])
    .execute();

  // Kitchen completion records
  await db.schema
    .createTableIfNotExists('kitchen_completion_records')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('kitchen_ticket_id', 'varchar(255)', (c) => c.notNull().references('kitchen_tickets.id').onDelete('cascade')),
      db.schema.createTableColumn('kitchen_ticket_item_id', 'varchar(255)'),
      db.schema.createTableColumn('completed_by', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('completed_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('duration_seconds', 'int'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_completion_ticket_idx')
    .on('kitchen_completion_records')
    .columns(['kitchen_ticket_id'])
    .execute();

  // Preparation time snapshots (for analytics)
  await db.schema
    .createTableIfNotExists('kitchen_preparation_time_logs')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('kitchen_ticket_id', 'varchar(255)'),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)'),
      db.schema.createTableColumn('station_id', 'varchar(255)'),
      db.schema.createTableColumn('preparation_time_seconds', 'int', (c) => c.notNull()),
      db.schema.createTableColumn('order_type', 'varchar(50)'),
      db.schema.createTableColumn('source', 'varchar(50)'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('kitchen_prep_logs_org_created_idx')
    .on('kitchen_preparation_time_logs')
    .columns(['organization_id', 'created_at'])
    .execute();
}
