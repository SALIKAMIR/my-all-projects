import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('organizations')
    .addColumn('id', 'varchar(255)', (col) => col.primaryKey())
    .addColumn('tenant_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('slug', 'varchar(255)', (col) => col.notNull())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('settings', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('organizations_slug_unique', ['slug'])
    .addForeignKeyConstraint('organizations_tenant_id_fk', ['tenant_id'], 'platform_tenants', ['id'], (cb) => cb.onDelete('cascade'))
    .execute();

  await db.schema
    .createIndex('organizations_tenant_id_idx')
    .on('organizations')
    .columns(['tenant_id'])
    .execute();

  await db.schema
    .createIndex('organizations_slug_idx')
    .on('organizations')
    .columns(['slug'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('organizations').execute();
}
