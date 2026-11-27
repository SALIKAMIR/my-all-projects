#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Development seed: inserts (or reuses) a single demo platform tenant.
 *
 * Run `db:migrate` first; this script never creates or alters tables.
 */
'use strict';

const { Kysely, PostgresDialect } = require('kysely');
const { Pool } = require('pg');

const DEMO_SLUG = 'essenziat-demo';

const connectionString =
  process.env.ESENZIAT_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat';

async function main() {
  const db = new Kysely({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString }) }),
  });

  try {
    const existing = await db
      .selectFrom('platform_tenants')
      .select('id')
      .where('slug', '=', DEMO_SLUG)
      .executeTakeFirst();

    if (existing) {
      // eslint-disable-next-line no-console
      console.log('[esenziat-db] demo tenant already present:', existing.id);
      return;
    }

    const now = new Date();
    const inserted = await db
      .insertInto('platform_tenants')
      .values({
        id: crypto.randomUUID(),
        slug: DEMO_SLUG,
        name: 'ESSENZIAT Demo Restaurant',
        status: 'active',
        created_at: now,
        updated_at: now,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // eslint-disable-next-line no-console
    console.log('[esenziat-db] seeded demo tenant:', inserted.id);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[esenziat-db] seed failed (run `db:migrate` first):', err && err.message);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}

main();
