import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapOrdersSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('order_status_history')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('order_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('from_status', 'varchar(50)'),
      db.schema.createTableColumn('to_status', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('changed_by', 'varchar(255)'),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('order_status_history_order_idx')
    .on('order_status_history')
    .columns(['order_id'])
    .execute();

  await db.schema
    .createTableIfNotExists('orders')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('customer_id', 'varchar(255)'),
      db.schema.createTableColumn('table_id', 'varchar(255)'),
      db.schema.createTableColumn('reservation_id', 'varchar(255)'),
      db.schema.createTableColumn('employee_id', 'varchar(255)'),
      db.schema.createTableColumn('type', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('source', 'varchar(50)', (c) => c.notNull().default('pos')),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('subtotal', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('tax_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('discount_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('service_charge_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('delivery_charge', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('total_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('tax_rate', 'numeric(5,2)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('customer_notes', 'text'),
      db.schema.createTableColumn('internal_notes', 'text'),
      db.schema.createTableColumn('special_instructions', 'text'),
      db.schema.createTableColumn('coupon_code', 'varchar(120)'),
      db.schema.createTableColumn('contact_phone', 'varchar(30)'),
      db.schema.createTableColumn('contact_name', 'varchar(255)'),
      db.schema.createTableColumn('delivery_address', 'jsonb'),
      db.schema.createTableColumn('delivery_time', 'timestamptz'),
      db.schema.createTableColumn('scheduled_for', 'timestamptz'),
      db.schema.createTableColumn('ready_by', 'timestamptz'),
      db.schema.createTableColumn('cancelled_at', 'timestamptz'),
      db.schema.createTableColumn('cancelled_by', 'varchar(255)'),
      db.schema.createTableColumn('cancellation_reason', 'text'),
      db.schema.createTableColumn('no_of_guests', 'int'),
      db.schema.createTableColumn('channel_order_id', 'varchar(255)'),
      db.schema.createTableColumn('channel_integration_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('completed_at', 'timestamptz'),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_org_branch_idx')
    .on('orders')
    .columns(['organization_id', 'branch_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_status_idx')
    .on('orders')
    .columns(['status'])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_table_idx')
    .on('orders')
    .columns(['table_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_customer_idx')
    .on('orders')
    .columns(['customer_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_type_idx')
    .on('orders')
    .columns(['type'])
    .execute();

  await db.schema
    .createIndexIfNotExists('orders_source_idx')
    .on('orders')
    .columns(['source'])
    .execute();

  await db.schema.createIndexIfNotExists('orders_created_at_idx').on('orders').columns(['created_at']).execute();

  // Order items
  await db.schema
    .createTableIfNotExists('order_items')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('order_id', 'varchar(255)', (c) => c.notNull().references('orders.id').onDelete('cascade')),
      db.schema.createTableColumn('menu_item_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'int', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('unit_price', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('price', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('tax_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('discount_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('variant_id', 'varchar(255)'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('special_instructions', 'text'),
      db.schema.createTableColumn('customizations', 'jsonb'),
      db.schema.createTableColumn('addons', 'jsonb'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('station_ids', 'jsonb'),
      db.schema.createTableColumn('prepared_at', 'timestamptz'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('order_items_order_idx')
    .on('order_items')
    .columns(['order_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('order_items_menu_item_idx')
    .on('order_items')
    .columns(['menu_item_id'])
    .execute();

  // Payments
  await db.schema
    .createTableIfNotExists('payments')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('order_id', 'varchar(255)', (c) => c.notNull().references('orders.id').onDelete('cascade')),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('amount', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('method', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('reference_id', 'varchar(255)'),
      db.schema.createTableColumn('provider', 'varchar(50)'),
      db.schema.createTableColumn('provider_payment_id', 'varchar(255)'),
      db.schema.createTableColumn('provider_order_id', 'varchar(255)'),
      db.schema.createTableColumn('provider_response', 'jsonb'),
      db.schema.createTableColumn('razorpay_order_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_payment_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_signature', 'varchar(500)'),
      db.schema.createTableColumn('gateway_response_code', 'varchar(50)'),
      db.schema.createTableColumn('captured_amount', 'numeric(14,2)'),
      db.schema.createTableColumn('refunded_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('internal_notes', 'text'),
      db.schema.createTableColumn('idempotency_key', 'varchar(255)'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('processed_by', 'varchar(255)'),
      db.schema.createTableColumn('error_code', 'varchar(120)'),
      db.schema.createTableColumn('error_message', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('captured_at', 'timestamptz'),
      db.schema.createTableColumn('failed_at', 'timestamptz'),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
      db.schema.createTableColumn('metadata', 'jsonb'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('payments_order_idx')
    .on('payments')
    .columns(['order_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('payments_idempotency_key_uidx')
    .on('payments')
    .columns(['organization_id', 'idempotency_key'])
    .unique()
    .execute();

  await db.schema
    .createIndexIfNotExists('payments_provider_payment_id_idx')
    .on('payments')
    .columns(['provider', 'provider_payment_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('payments_status_idx')
    .on('payments')
    .columns(['status'])
    .execute();

  await db.schema
    .createIndexIfNotExists('payments_created_at_idx')
    .on('payments')
    .columns(['created_at'])
    .execute();

  // Refunds
  await db.schema
    .createTableIfNotExists('refunds')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('payment_id', 'varchar(255)', (c) => c.notNull().references('payments.id').onDelete('cascade')),
      db.schema.createTableColumn('order_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('amount', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('reason', 'text'),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('approved_by', 'varchar(255)'),
      db.schema.createTableColumn('approved_at', 'timestamptz'),
      db.schema.createTableColumn('processed_by', 'varchar(255)'),
      db.schema.createTableColumn('processed_at', 'timestamptz'),
      db.schema.createTableColumn('provider_refund_id', 'varchar(255)'),
      db.schema.createTableColumn('provider_response', 'jsonb'),
      db.schema.createTableColumn('requires_approval', 'boolean', (c) => c.notNull().default(false)),
      db.schema.createTableColumn('approval_workflow_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('refunds_payment_idx')
    .on('refunds')
    .columns(['payment_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('refunds_order_idx')
    .on('refunds')
    .columns(['order_id'])
    .execute();

  // Cash shifts
  await db.schema
    .createTableIfNotExists('cash_shifts')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('employee_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('open')),
      db.schema.createTableColumn('opening_amount', 'numeric(14,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('opening_notes', 'text'),
      db.schema.createTableColumn('closing_amount', 'numeric(14,2)'),
      db.schema.createTableColumn('expected_amount', 'numeric(14,2)'),
      db.schema.createTableColumn('variance', 'numeric(14,2)'),
      db.schema.createTableColumn('variance_notes', 'text'),
      db.schema.createTableColumn('closed_by', 'varchar(255)'),
      db.schema.createTableColumn('closed_at', 'timestamptz'),
      db.schema.createTableColumn('notes', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('cash_shifts_org_branch_status_idx')
    .on('cash_shifts')
    .columns(['organization_id', 'branch_id', 'status'])
    .execute();

  // Cash transactions
  await db.schema
    .createTableIfNotExists('cash_transactions')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('cash_shift_id', 'varchar(255)', (c) => c.notNull().references('cash_shifts.id').onDelete('cascade')),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('type', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('amount', 'numeric(14,2)', (c) => c.notNull()),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('description', 'text'),
      db.schema.createTableColumn('reference_type', 'varchar(50)'),
      db.schema.createTableColumn('reference_id', 'varchar(255)'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('cash_transactions_shift_idx')
    .on('cash_transactions')
    .columns(['cash_shift_id'])
    .execute();

  // Reprint history (receipts/invoices)
  await db.schema
    .createTableIfNotExists('document_reprints')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('document_type', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('document_number', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('reference_id', 'varchar(255)'),
      db.schema.createTableColumn('printed_by', 'varchar(255)'),
      db.schema.createTableColumn('printed_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('printer_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('document_reprints_document_number_idx')
    .on('document_reprints')
    .columns(['document_type', 'document_number'])
    .execute();

  // Offline pending operations queue (idempotent sync)
  await db.schema
    .createTableIfNotExists('offline_pending_operations')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('branch_id', 'varchar(255)'),
      db.schema.createTableColumn('device_id', 'varchar(255)'),
      db.schema.createTableColumn('operation_type', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('payload', 'jsonb', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('idempotency_key', 'varchar(255)'),
      db.schema.createTableColumn('attempt_count', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('last_attempt_at', 'timestamptz'),
      db.schema.createTableColumn('error', 'text'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('processed_at', 'timestamptz'),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('offline_ops_org_pending_idx')
    .on('offline_pending_operations')
    .columns(['organization_id', 'status', 'created_at'])
    .execute();
}
