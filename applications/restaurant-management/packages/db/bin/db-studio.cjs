#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Database inspector: lists the public tables of the configured database.
 */
'use strict';

const { Pool } = require('pg');

const connectionString =
  process.env.ESENZIAT_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat';

async function main() {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });

  try {
    const { rows } = await pool.query(
      "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
    );
    // eslint-disable-next-line no-console
    console.log('[esenziat-db] public tables:');
    for (const row of rows) {
      // eslint-disable-next-line no-console
      console.log('  -', row.table_name);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[esenziat-db] studio query failed:', err && err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
