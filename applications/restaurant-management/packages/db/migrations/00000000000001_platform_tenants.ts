import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('platform_tenants')
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('slug', 'varchar(255)', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('settings', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('platform_tenants_slug_unique', ['slug'])
    .execute();

  await db.schema
    .createIndex('platform_tenants_slug_idx')
    .on('platform_tenants')
    .columns(['slug'])
    .execute();

  await db.schema
    .createIndex('platform_tenants_status_idx')
    .on('platform_tenants')
    .columns(['status'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('platform_tenants').execute();
}
