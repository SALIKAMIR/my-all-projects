import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapDeliverySchema() {
  const db = getDb();
  await db.schema.createTableIfNotExists('delivery_zones').columns([db.schema.createTableColumn('id', 'varchar(120)', (c) => c.primaryKey()), db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('delivery_charge', 'numeric(12,2)', (c) => c.notNull().default(0)), db.schema.createTableColumn('minimum_order_value', 'numeric(12,2)', (c) => c.notNull().default(0)), db.schema.createTableColumn('serviceable_pincodes', 'jsonb'), db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')), db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('deleted_at', 'timestamptz')]).execute();
  await db.schema.createIndexIfNotExists('delivery_zones_org_idx').on('delivery_zones').columns(['organization_id']).execute();
}
