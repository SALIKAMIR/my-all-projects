import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapSubscriptionsSchema() {
  const db = getDb();

  await db.schema
    .createTableIfNotExists('subscriptions')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull().references('organizations.id').onDelete('cascade')),
      db.schema.createTableColumn('plan_id', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('trialing')),
      db.schema.createTableColumn('billing_mode', 'varchar(20)', (c) => c.notNull().default('monthly')),
      db.schema.createTableColumn('current_period_start', 'timestamptz', (c) => c.notNull()),
      db.schema.createTableColumn('current_period_end', 'timestamptz', (c) => c.notNull()),
      db.schema.createTableColumn('trial_ends_at', 'timestamptz'),
      db.schema.createTableColumn('trial_days', 'int', (c) => c.notNull().default(7)),
      db.schema.createTableColumn('cancelled_at', 'timestamptz'),
      db.schema.createTableColumn('cancellation_reason', 'text'),
      db.schema.createTableColumn('cancelled_by', 'varchar(255)'),
      db.schema.createTableColumn('amount_due', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('payment_status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('payment_method_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_subscription_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_order_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_payment_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_signature', 'varchar(500)'),
      db.schema.createTableColumn('next_billing_at', 'timestamptz'),
      db.schema.createTableColumn('last_billing_at', 'timestamptz'),
      db.schema.createTableColumn('failed_payment_count', 'int', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('grace_period_ends_at', 'timestamptz'),
      db.schema.createTableColumn('granted_storage_mb', 'int'),
      db.schema.createTableColumn('granted_max_branches', 'int'),
      db.schema.createTableColumn('granted_max_staff', 'int'),
      db.schema.createTableColumn('granted_max_orders_per_day', 'int'),
      db.schema.createTableColumn('feature_flags', 'jsonb'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_by', 'varchar(255)'),
      db.schema.createTableColumn('updated_by', 'varchar(255)'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('subscriptions_org_idx')
    .on('subscriptions')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('subscriptions_org_status_uidx')
    .on('subscriptions')
    .columns(['organization_id', 'status'])
    .unique()
    .execute();

  await db.schema
    .createIndexIfNotExists('subscriptions_status_idx')
    .on('subscriptions')
    .columns(['status'])
    .execute();

  // Subscription invoices
  await db.schema
    .createTableIfNotExists('subscription_invoices')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull().references('organizations.id').onDelete('cascade')),
      db.schema.createTableColumn('subscription_id', 'varchar(255)', (c) => c.notNull().references('subscriptions.id').onDelete('cascade')),
      db.schema.createTableColumn('invoice_number', 'varchar(50)', (c) => c.notNull()),
      db.schema.createTableColumn('period_start', 'timestamptz', (c) => c.notNull()),
      db.schema.createTableColumn('period_end', 'timestamptz', (c) => c.notNull()),
      db.schema.createTableColumn('amount_due', 'numeric(12,2)', (c) => c.notNull()),
      db.schema.createTableColumn('amount_paid', 'numeric(12,2)', (c) => c.notNull().default(0)),
      db.schema.createTableColumn('currency', 'varchar(10)', (c) => c.notNull().default('INR')),
      db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('pending')),
      db.schema.createTableColumn('billing_mode', 'varchar(20)', (c) => c.notNull()),
      db.schema.createTableColumn('plan_id', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('razorpay_invoice_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_payment_id', 'varchar(255)'),
      db.schema.createTableColumn('razorpay_signature', 'varchar(500)'),
      db.schema.createTableColumn('paid_at', 'timestamptz'),
      db.schema.createTableColumn('due_at', 'timestamptz'),
      db.schema.createTableColumn('failure_reason', 'text'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('subscription_invoices_org_idx')
    .on('subscription_invoices')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndexIfNotExists('subscription_invoices_invoice_number_uidx')
    .on('subscription_invoices')
    .columns(['invoice_number'])
    .unique()
    .execute();

  await db.schema
    .createIndexIfNotExists('subscription_invoices_status_idx')
    .on('subscription_invoices')
    .columns(['status'])
    .execute();

  // Usage events (for platform usage monitoring)
  await db.schema
    .createTableIfNotExists('usage_events')
    .columns([
      db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()),
      db.schema.createTableColumn('organization_id', 'varchar(255)', (c) => c.notNull()),
      db.schema.createTableColumn('event_type', 'varchar(120)', (c) => c.notNull()),
      db.schema.createTableColumn('quantity', 'numeric(14,2)', (c) => c.notNull().default(1)),
      db.schema.createTableColumn('reference_type', 'varchar(120)'),
      db.schema.createTableColumn('reference_id', 'varchar(255)'),
      db.schema.createTableColumn('metadata', 'jsonb'),
      db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)),
      db.schema.createTableColumn('deleted_at', 'timestamptz'),
    ])
    .execute();

  await db.schema
    .createIndexIfNotExists('usage_events_org_created_idx')
    .on('usage_events')
    .columns(['organization_id', 'created_at'])
    .execute();
}
