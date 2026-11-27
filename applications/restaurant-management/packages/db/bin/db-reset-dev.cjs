#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Development-only reset helper.
 *
 * This ONLY affects the dev/demo database and ONLY removes demo data, never production data.
 * It is provided to unblock local development when seed state becomes inconsistent.
 */
'use strict';

const path = require('path');
const { Kysely, PostgresDialect } = require('kysely');
const { Pool } = require('pg');

function envVar(key, fallback) {
  return process.env[key] ?? fallback;
}

const dbUrl = envVar('ESENZIAT_DATABASE_URL', envVar('DATABASE_URL', 'postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat'));

async function main() {
  // eslint-disable-next-line no-console
  console.log('[esenziat-db] dev reset requested. This will clear demo data if present.');

  const dialect = new PostgresDialect({
    pool: new Pool({ connectionString: dbUrl }),
  });

  const db = new Kysely({ dialect, log: false });

  try {
    // Example: clear demo platform_tenants rows we created via seed
    await db.deleteFrom('platform_tenants').where('slug', '=', 'essenziat-demo').execute();
    // eslint-disable-next-line no-console
    console.log('[esenziat-db] cleared demo tenant rows (if any).');
  } catch (err) {
    // Table may not exist yet; that is fine for reset.
    // eslint-disable-next-line no-console
    console.warn('[esenziat-db] reset skipped (table may not exist yet):', err && err.message);
  } finally {
    await db.destroy();
  }
}

main();
