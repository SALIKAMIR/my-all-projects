import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('users')
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('tenant_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('branch_id', 'varchar(255)')
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('password_hash', 'varchar(255)', (col) => col.notNull())
    .addColumn('full_name', 'varchar(255)')
    .addColumn('avatar_url', 'varchar(500)')
    .addColumn('phone', 'varchar(50)')
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('role', 'varchar(100)', (col) => col.notNull().defaultTo('user'))
    .addColumn('last_login_at', 'timestamptz')
    .addColumn('settings', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('users_email_unique', ['email'])
    .addForeignKeyConstraint('users_tenant_id_fk', ['tenant_id'], 'platform_tenants', ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('users_branch_id_fk', ['branch_id'], 'branches', ['id'], (cb) => cb.onDelete('set null'))
    .addForeignKeyConstraint('users_organization_id_fk', ['organization_id'], 'organizations', ['id'], (cb) => cb.onDelete('cascade'))
    .execute();

  await db.schema
    .createIndex('users_tenant_id_idx')
    .on('users')
    .columns(['tenant_id'])
    .execute();

  await db.schema
    .createIndex('users_organization_id_idx')
    .on('users')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndex('users_email_idx')
    .on('users')
    .columns(['email'])
    .execute();

  await db.schema
    .createIndex('users_branch_id_idx')
    .on('users')
    .columns(['branch_id'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('users').execute();
}
