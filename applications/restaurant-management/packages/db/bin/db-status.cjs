#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Database status check: connection settings plus a live round-trip to PostgreSQL.
 */
'use strict';

const { Pool } = require('pg');

const connectionString =
  process.env.ESENZIAT_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat';

async function main() {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });
  // eslint-disable-next-line no-console
  console.log('[esenziat-db] environment:', process.env.ESENZIAT_ENV ?? '(unset)', '| NODE_ENV:', process.env.NODE_ENV ?? '(unset)');
  // eslint-disable-next-line no-console
  console.log('[esenziat-db] target:', connectionString.replace(/:\/\/([^:]+):[^@]*@/, '://$1:****@'));

  try {
    const { rows } = await pool.query(
      "select current_database() as database, (select count(*)::int from pg_tables where schemaname = 'public') as tables",
    );
    // eslint-disable-next-line no-console
    console.log(`[esenziat-db] connected OK to ${rows[0].database} (${rows[0].tables} public tables).`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[esenziat-db] connection failed:', err && err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
