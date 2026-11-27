import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapInventorySchema() {
  const db = getDb();

  // Ingredients
  await db.schema
    .createTableIfNotExists('ingredients')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('slug', 'varchar(255)'),
      db.schema.createTableColumn('sku', 'varchar(120)'),
      db.schema.createTableColumn('category', 'varchar(255)'),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('purchase_unit', 'varchar(50)'),
      db.schema.createTableColumn('conversion_to_purchase_unit', 'numeric(12,4)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('cost_price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('cost_currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('min_stock_level', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('reorder_quantity', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('allow_expiry_tracking', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('allow_batch_tracking', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('image_url', 'text'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('ingredients_org_idx')
    .on('ingredients')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('ingredients_org_sku_uidx')
    .on('ingredients')
    .columns(['organization_id', 'sku'])
    .unique()
    .execute();

  // Units of measurement catalog
  await db.schema
    .createTableIfNotExists('units_of_measure')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('symbol', 'varchar(20)'),
      db.schema.createTableColumn('category', 'varchar(120)'),
      db.schema.createTableColumn('base_unit_id', 'varchar(255)'),
      db.schema.createTableColumn('conversion_to_base', 'numeric(12,4)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('is_system', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('units_of_measure_org_idx')
    .on('units_of_measure')
    .columns(['organization_id'])
    .execute();

  // Recipes
  await db.schema
    .createTableIfNotExists('recipes')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)'),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('version', 'int', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('yield_quantity', 'numeric(12,2)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('yield_unit', 'varchar(50)', (c) => c.notNull().default('serving')),
      db.schema.createTableColumn('portion_size', 'numeric(12,2)'),
      db.schema.createTableColumn('prep_time_minutes', 'int'),
      db.schema.createTableColumn('cook_time_minutes', 'int'),
      db.schema.createTableColumn('instructions', 'text'),
      db.schema.createTableColumn('cost_per_portion', 'numeric(12,2)'),
      db.schema.createTableColumn('food_cost_percent', 'numeric(5,2)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('draft')),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('recipes_org_idx')
    .on('recipes')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('recipes_menu_item_idx')
    .on('recipes')
    .columns(['menu_item_id'])
    .execute();

  // Recipe ingredients
  await db.schema
    .createTableIfNotExists('recipe_ingredients')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('recipe_id', 'varchar(255)', (c) => c.notNull().references('recipes.id').onDelete('cascade')),
      db.schema.createTableColumn('ingredient_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'numeric(12,4)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('cost_price_at_time', 'numeric(12,2)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('recipe_ingredients_recipe_idx')
    .on('recipe_ingredients')
    .columns(['recipe_id'])
    .execute();

  // Recipe versions
  await db.schema
    .createTableIfNotExists('recipe_versions')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('recipe_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('version', 'int', (c) => c.notNull()),
      db.schema.createTableColumn('snapshot', 'jsonb', (c) => c.notNull()),
      db.schema.createTableColumn('changed_by', 'varchar(255)'),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('recipe_versions_recipe_idx')
    .on('recipe_versions')
    .columns(['recipe_id', 'version'])
    .execute();

  // Ingredient cost history
  await db.schema
    .createTableIfNotExists('ingredient_cost_history')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('ingredient_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('cost_price', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('cost_currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('effective_from', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('effective_to', 'timestamptz'),
      db.schema.createTableColumn('changed_by', 'varchar(255)'),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('ingredient_cost_history_ingredient_idx')
    .on('ingredient_cost_history')
    .columns(['ingredient_id', 'effective_from'])
    .execute();

  // Stock categories
  await db.schema
    .createTableIfNotExists('stock_categories')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('slug', 'varchar(120)'),
      db.schema.createTableColumn('type', 'varchar(120)', (c) => c.notNull().default('raw_material')),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('icon', 'varchar(500)'),
      db.schema.createTableColumn('sort_order', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('is_system', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_categories_org_idx')
    .on('stock_categories')
    .columns(['organization_id'])
    .execute();

  // Inventory items (mapped to ingredients for a branch)
  await db.schema
    .createTableIfNotExists('inventory_items')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('ingredient_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('stock_category_id', 'varchar(255)'),
      db.schema.createTableColumn('name', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('sku', 'varchar(120)'),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('purchase_unit', 'varchar(50)'),
      db.schema.createTableColumn('conversion_to_purchase_unit', 'numeric(12,4)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('current_stock', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('reserved_stock', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('available_stock', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('min_stock_level', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('reorder_quantity', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('cost_price', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('cost_currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('allow_expiry_tracking', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('allow_batch_tracking', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_items_org_branch_idx')
    .on('inventory_items')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_items_ingredient_idx')
    .on('inventory_items')
    .columns(['ingredient_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_items_sku_idx')
    .on('inventory_items')
    .columns(['sku'])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_items_status_idx')
    .on('inventory_items')
    .columns(['status'])
    .execute();

  // Stock transactions ledger (transaction-safe)
  await db.schema
    .createTableIfNotExists('stock_transactions')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('inventory_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('transaction_type', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('previous_stock', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('new_stock', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('cost_price', 'numeric(12,2)'),
      db.schema.createTableColumn('total_cost', 'numeric(14,2)'),
      db.schema.createTableColumn('reference_type', 'varchar(120)'),
      db.schema.createTableColumn('reference_id', 'varchar(255)'),
      db.schema.createTableColumn('batch_number', 'varchar(120)'),
      db.schema.createTableColumn('expiry_date', 'date'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approval_workflow_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transactions_org_branch_idx')
    .on('stock_transactions')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transactions_inventory_item_idx')
    .on('stock_transactions')
    .columns(['inventory_item_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transactions_reference_idx')
    .on('stock_transactions')
    .columns(['reference_type', 'reference_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transactions_created_at_idx')
    .on('stock_transactions')
    .columns(['created_at'])
    .execute();

  // Prevent double deduction: unique constraint on reference for stock-out transactions
  await db.schema
    .createIndexIfNotExists('stock_transactions_out_ref_uidx')
    .on('stock_transactions')
    .columns(['transaction_type', 'reference_type', 'reference_id'])
    .unique()
    .execute();

  // Batches
  await db.schema
    .createTableIfNotExists('inventory_batches')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('inventory_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('batch_number', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('expiry_date', 'date'),
      db.schema.createTableColumn('cost_price', 'numeric(12,2)'),
      db.schema.createTableColumn('manufacture_date', 'date'),
      db.schema.createTableColumn('supplier', 'varchar(255)'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_batches_org_branch_idx')
    .on('inventory_batches')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_batches_expiry_idx')
    .on('inventory_batches')
    .columns(['expiry_date'])
    .execute();

  await db.schema
    .createIndexIfNotExists('inventory_batches_item_batch_uidx')
    .on('inventory_batches')
    .columns(['inventory_item_id', 'batch_number'])
    .unique()
    .execute();

  // Physical stock counts
  await db.schema
    .createTableIfNotExists('stock_counts')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('inventory_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('counted_by', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('counted_quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('system_quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('variance', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('variance_value', 'numeric(14,2)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('approved_adjustment', 'numeric(12,2)'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('count_date', 'date', (c) => c.notNull().default(sql`current_date`)),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_counts_org_branch_idx')
    .on('stock_counts')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_counts_item_idx')
    .on('stock_counts')
    .columns(['inventory_item_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_counts_count_date_idx')
    .on('stock_counts')
    .columns(['count_date'])
    .execute();

  // Wastage / spoilage / damage records
  await db.schema
    .createTableIfNotExists('stock_wastage')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('inventory_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('batch_id', 'varchar(255)'),
      db.schema.createTableColumn('quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('wastage_type', 'varchar(50)', (c) => c.notNull().default('wastage')),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('recorded_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('requires_approval', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('approval_workflow_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_wastage_org_branch_idx')
    .on('stock_wastage')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_wastage_item_idx')
    .on('stock_wastage')
    .columns(['inventory_item_id'])
    .execute();

  // Stock transfers (between branches)
  await db.schema
    .createTableIfNotExists('stock_transfers')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('from_branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('to_branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('requested_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('completed_at', 'timestamptz'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transfers_org_idx')
    .on('stock_transfers')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transfers_from_idx')
    .on('stock_transfers')
    .columns(['from_branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transfers_to_idx')
    .on('stock_transfers')
    .columns(['to_branch_id'])
    .execute();

  // Stock transfer items
  await db.schema
    .createTableIfNotExists('stock_transfer_items')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('stock_transfer_id', 'varchar(255)', (c) => c.notNull().references('stock_transfers.id').onDelete('cascade')),
      db.schema.createTableColumn('inventory_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('unit', 'varchar(50)', (c) => c.notNull().default('pcs')),
      db.schema.createTableColumn('from_quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('to_quantity', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('batch_id', 'varchar(255)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('stock_transfer_items_transfer_idx')
    .on('stock_transfer_items')
    .columns(['stock_transfer_id'])
    .execute();
}
