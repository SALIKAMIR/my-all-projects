import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapCustomersSchema() {
  const db = getDb();
  await db.schema.createTableIfNotExists('customers').columns([db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()), db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('email', 'varchar(255)'), db.schema.createTableColumn('phone', 'varchar(30)'), db.schema.createTableColumn('notes', 'text'), db.schema.createTableColumn('tags', 'jsonb'), db.schema.createTableColumn('preferences', 'jsonb'), db.schema.createTableColumn('consent_email', 'boolean', (c) => c.notNull().default(true)), db.schema.createTableColumn('consent_sms', 'boolean', (c) => c.notNull().default(true)), db.schema.createTableColumn('consent_whatsapp', 'boolean', (c) => c.notNull().default(false)), db.schema.createTableColumn('loyalty_tier', 'varchar(60)'), db.schema.createTableColumn('loyalty_points', 'int', (c) => c.notNull().default(0)), db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')), db.schema.createTableColumn('last_order_at', 'timestamptz'), db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('deleted_at', 'timestamptz')]).execute();
  await db.schema.createIndexIfNotExists('customers_org_email_uidx').on('customers').columns(['organization_id', 'email']).unique().execute();
  await db.schema.createIndexIfNotExists('customers_org_phone_uidx').on('customers').columns(['organization_id', 'phone']).unique().execute();
  await db.schema.createIndexIfNotExists('customers_org_status_idx').on('customers').columns(['organization_id', 'status']).execute();
  await db.schema.createIndexIfNotExists('customers_last_order_idx').on('customers').columns(['last_order_at']).execute();
}
