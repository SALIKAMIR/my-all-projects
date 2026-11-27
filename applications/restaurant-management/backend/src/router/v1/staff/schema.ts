import { sql } from 'kysely';
import { getDb } from '@esenziat/db';

export async function bootstrapStaffSchema() {
  const db = getDb();
  await db.schema.createTableIfNotExists('users').columns([db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey()), db.schema.createTableColumn('tenant_id', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('email', 'varchar(255)', (c) => c.notNull()), db.schema.createTableColumn('phone', 'varchar(30)'), db.schema.createTableColumn('password_hash', 'varchar(255)'), db.schema.createTableColumn('name', 'varchar(255)'), db.schema.createTableColumn('avatar_url', 'text'), db.schema.createTableColumn('department', 'varchar(120)'), db.schema.createTableColumn('role', 'varchar(120)'), db.schema.createTableColumn('status', 'varchar(50)', (c) => c.notNull().default('active')), db.schema.createTableColumn('email_verified', 'boolean', (c) => c.notNull().default(false)), db.schema.createTableColumn('phone_verified', 'boolean', (c) => c.notNull().default(false)), db.schema.createTableColumn('mfa_enabled', 'boolean', (c) => c.notNull().default(false)), db.schema.createTableColumn('mfa_secret', 'varchar(255)'), db.schema.createTableColumn('last_login_at', 'timestamptz'), db.schema.createTableColumn('settings', 'jsonb'), db.schema.createTableColumn('created_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('updated_at', 'timestamptz', (c) => c.notNull().default(sql`now()`)), db.schema.createTableColumn('deleted_at', 'timestamptz')]).execute();
  await db.schema.createIndexIfNotExists('users_tenant_email_uidx').on('users').columns(['tenant_id', 'email']).unique().execute();
  await db.schema.createIndexIfNotExists('users_tenant_phone_idx').on('users').columns(['tenant_id', 'phone']).execute();
  await db.schema.createIndexIfNotExists('users_status_idx').on('users').columns(['status']).execute();
}
