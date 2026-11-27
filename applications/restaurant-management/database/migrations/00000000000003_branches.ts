import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('branches')
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('tenant_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('organization_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('slug', 'varchar(255)', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('settings', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('branches_slug_unique', ['slug'])
    .addForeignKeyConstraint('branches_tenant_id_fk', ['tenant_id'], 'platform_tenants', ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('branches_organization_id_fk', ['organization_id'], 'organizations', ['id'], (cb) => cb.onDelete('cascade'))
    .execute();

  await db.schema
    .createIndex('branches_tenant_id_idx')
    .on('branches')
    .columns(['tenant_id'])
    .execute();

  await db.schema
    .createIndex('branches_organization_id_idx')
    .on('branches')
    .columns(['organization_id'])
    .execute();

  await db.schema
    .createIndex('branches_slug_idx')
    .on('branches')
    .columns(['slug'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('branches').execute();
}
