import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

/**
 * Idempotent bootstrap of menu-related tables and indexes.
 * This is NOT a replacement for migrations; it is a safety net for local dev so
 * the menus API works immediately even if migrations were not run yet.
 */
export async function bootstrapMenuSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('menu_categories')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)'),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('icon', 'varchar(500)'),
      db.schema.createTableColumn('image_url', 'text'),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_categories_org_idx')
    .on('menu_categories')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_categories_org_branch_uidx')
    .on('menu_categories')
    .columns(['organization_id', 'branch_id', 'name'])
    .unique()
    .execute();

  // Menu items
  await db.schema
    .createTableIfNotExists('menu_items')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)'),
      db.schema.createTableColumn('category_id', 'varchar(255)'),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('base_price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('image_url', 'text'),
      db.schema.createTableColumn('dietary_labels', 'jsonb'),
      db.schema.createTableColumn('allergen_information', 'jsonb'),
      db.schema.createTableColumn('preparation_time_minutes', 'int'),
      db.schema.createTableColumn('available', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('sold_out', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('station_ids', 'jsonb'),
      db.schema.createTableColumn('options', 'jsonb'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_items_org_idx')
    .on('menu_items')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_items_org_branch_idx')
    .on('menu_items')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_items_category_idx')
    .on('menu_items')
    .columns(['category_id'])
    .execute();

  // Variants
  await db.schema
    .createTableIfNotExists('menu_variants')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('price_adjustment', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('options', 'jsonb'),
      db.schema.createTableColumn('available', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_variants_item_idx')
    .on('menu_variants')
    .columns(['menu_item_id'])
    .execute();

  // Addons
  await db.schema
    .createTableIfNotExists('menu_addons')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('applies_to_categories', 'jsonb'),
      db.schema.createTableColumn('applies_to_items', 'jsonb'),
      db.schema.createTableColumn('multiple_allowed', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('max_quantity', 'int', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('available', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_addons_org_idx')
    .on('menu_addons')
    .columns(['organization_id'])
    .execute();

  // Combos
  await db.schema
    .createTableIfNotExists('menu_combos')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('base_price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('items', 'jsonb', (c) => c.notNull()),
      db.schema.createTableColumn('discounts', 'jsonb'),
      db.schema.createTableColumn('available', 'boolean', (c) => c.notNull().default(true)),
      db.schema.createTableColumn('thumbnail_url', 'text'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_combos_org_idx')
    .on('menu_combos')
    .columns(['organization_id'])
    .execute();

  // Item image storage placeholder (metadata only; actual files use storage service)
  await db.schema
    .createTableIfNotExists('menu_item_media')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('url', 'text', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(50)', (c) => c.notNull().default('image')),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_item_media_item_idx')
    .on('menu_item_media')
    .columns(['menu_item_id'])
    .execute();

  // Outlet-specific pricing
  await db.schema
    .createTableIfNotExists('menu_item_branch_pricing')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_item_branch_pricing_uidx')
    .on('menu_item_branch_pricing')
    .columns(['menu_item_id', 'branch_id'])
    .unique()
    .execute();

  // Version history
  await db.schema
    .createTableIfNotExists('menu_item_versions')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('version', 'int', (c) => c.notNull()),
      db.schema.createTableColumn('snapshot', 'jsonb', (c) => c.notNull()),
      db.schema.createTableColumn('changed_by', 'varchar(255)'),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('menu_item_versions_item_idx')
    .on('menu_item_versions')
    .columns(['menu_item_id', 'version'])
    .execute();

  // Category media
  await db.schema
    .createTableIfNotExists('menu_category_media')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('category_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('url', 'text', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(50)', (c) => c.notNull().default('image')),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();
}
