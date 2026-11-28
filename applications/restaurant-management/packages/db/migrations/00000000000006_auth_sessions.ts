import { Kysely, sql } from 'kysely';

/**
 * Server-side authentication sessions.
 *
 * Only a SHA-256 hash of the session token is stored; the raw token lives in the
 * HttpOnly cookie and never touches the database or logs. Expired/revoked rows are
 * rejected at validation time and can be deleted by a maintenance job.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('user_sessions')
    .addColumn('id', 'varchar(64)', (col) => col.primaryKey())
    .addColumn('user_id', 'varchar(255)', (col) => col.notNull())
    .addColumn('token_hash', 'varchar(64)', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('last_seen_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('ip', 'varchar(64)')
    .addColumn('user_agent', 'varchar(512)')
    .addForeignKeyConstraint('user_sessions_user_id_fk', ['user_id'], 'users', ['id'], (cb) =>
      cb.onDelete('cascade'),
    )
    .execute();

  await db.schema
    .createIndex('user_sessions_token_hash_unique')
    .on('user_sessions')
    .columns(['token_hash'])
    .unique()
    .execute();

  await db.schema
    .createIndex('user_sessions_user_id_idx')
    .on('user_sessions')
    .columns(['user_id'])
    .execute();

  await db.schema
    .createIndex('user_sessions_expires_at_idx')
    .on('user_sessions')
    .columns(['expires_at'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('user_sessions').execute();
}
