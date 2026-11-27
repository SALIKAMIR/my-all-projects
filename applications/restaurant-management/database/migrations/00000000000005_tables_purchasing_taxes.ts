import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. dining_areas
  await db.schema
    .createTable('dining_areas')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('code', 'varchar(50)')
    .addColumn('description', 'text')
    .addColumn('floor_plan_data', 'jsonb')
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('sort_order', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createIndex('dining_areas_org_branch_idx')
    .ifNotExists()
    .on('dining_areas')
    .columns(['organization_id', 'branch_id'])
    .execute();

  // 2. restaurant_tables
  await db.schema
    .createTable('restaurant_tables')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('area_id', 'varchar(255)')
    .addColumn('table_number', 'varchar(50)', (col) => col.notNull())
    .addColumn('name', 'varchar(100)')
    .addColumn('capacity', 'integer', (col) => col.notNull().defaultTo(4))
    .addColumn('min_capacity', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('shape', 'varchar(50)', (col) => col.notNull().defaultTo('rectangle'))
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('available')) // available, occupied, reserved, cleaning, out_of_service
    .addColumn('current_order_id', 'varchar(255)')
    .addColumn('current_reservation_id', 'varchar(255)')
    .addColumn('position_x', 'numeric', (col) => col.defaultTo(0))
    .addColumn('position_y', 'numeric', (col) => col.defaultTo(0))
    .addColumn('position_z', 'numeric', (col) => col.defaultTo(0))
    .addColumn('rotation', 'numeric', (col) => col.defaultTo(0))
    .addColumn('dimensions', 'jsonb')
    .addColumn('metadata', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createIndex('restaurant_tables_org_branch_idx')
    .ifNotExists()
    .on('restaurant_tables')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndex('restaurant_tables_status_idx')
    .ifNotExists()
    .on('restaurant_tables')
    .columns(['status'])
    .execute();

  // 3. table_sessions
  await db.schema
    .createTable('table_sessions')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('table_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('order_id', 'varchar(255)')
    .addColumn('guest_count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('started_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('ended_at', 'timestamptz')
    .addColumn('server_id', 'varchar(255)')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 4. suppliers
  await db.schema
    .createTable('suppliers')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('contact_person', 'varchar(255)')
    .addColumn('email', 'varchar(255)')
    .addColumn('phone', 'varchar(50)')
    .addColumn('tax_number', 'varchar(100)')
    .addColumn('address', 'jsonb')
    .addColumn('payment_terms', 'varchar(100)')
    .addColumn('notes', 'text')
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createIndex('suppliers_org_idx')
    .ifNotExists()
    .on('suppliers')
    .columns(['organization_id'])
    .execute();

  // 5. purchase_orders
  await db.schema
    .createTable('purchase_orders')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('supplier_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('po_number', 'varchar(100)', (col) => col.notNull())
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('draft')) // draft, ordered, partially_received, received, cancelled
    .addColumn('order_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('expected_delivery_date', 'timestamptz')
    .addColumn('subtotal', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('tax_amount', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('total_amount', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('notes', 'text')
    .addColumn('created_by', 'varchar(255)')
    .addColumn('approved_by', 'varchar(255)')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createIndex('purchase_orders_org_branch_idx')
    .ifNotExists()
    .on('purchase_orders')
    .columns(['organization_id', 'branch_id'])
    .execute();

  // 6. purchase_order_items
  await db.schema
    .createTable('purchase_order_items')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('purchase_order_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('ingredient_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('quantity_ordered', 'numeric', (col) => col.notNull())
    .addColumn('quantity_received', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('unit', 'varchar(50)', (col) => col.notNull())
    .addColumn('unit_price', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('total_price', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 7. purchase_receipts
  await db.schema
    .createTable('purchase_receipts')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('purchase_order_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('receipt_number', 'varchar(100)')
    .addColumn('received_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('received_by', 'varchar(255)')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 8. purchase_receipt_items
  await db.schema
    .createTable('purchase_receipt_items')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('purchase_receipt_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('purchase_order_item_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('ingredient_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('quantity_accepted', 'numeric', (col) => col.notNull())
    .addColumn('quantity_rejected', 'numeric', (col) => col.notNull().defaultTo(0))
    .addColumn('unit', 'varchar(50)', (col) => col.notNull())
    .addColumn('rejection_reason', 'text')
    .addColumn('batch_number', 'varchar(100)')
    .addColumn('expiry_date', 'date')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 9. tax_rates
  await db.schema
    .createTable('tax_rates')
    .ifNotExists()
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)')
    .addColumn('name', 'varchar(100)', (col) => col.notNull())
    .addColumn('code', 'varchar(50)')
    .addColumn('rate_percent', 'numeric', (col) => col.notNull())
    .addColumn('is_inclusive', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('is_active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('components', 'jsonb') // e.g. CGST 2.5%, SGST 2.5%
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('tax_rates').ifExists().execute();
  await db.schema.dropTable('purchase_receipt_items').ifExists().execute();
  await db.schema.dropTable('purchase_receipts').ifExists().execute();
  await db.schema.dropTable('purchase_order_items').ifExists().execute();
  await db.schema.dropTable('purchase_orders').ifExists().execute();
  await db.schema.dropTable('suppliers').ifExists().execute();
  await db.schema.dropTable('table_sessions').ifExists().execute();
  await db.schema.dropTable('restaurant_tables').ifExists().execute();
  await db.schema.dropTable('dining_areas').ifExists().execute();
}
