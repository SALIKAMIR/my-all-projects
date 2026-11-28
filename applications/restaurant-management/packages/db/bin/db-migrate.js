#!/usr/bin/env node
/**
 * ESSENZIAT RESTAURANT OS
 * Database migration runner.
 */
import path from 'node:path';
import { Kysely, Migrator, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

function envVar(key, fallback) {
  return process.env[key] ?? fallback;
}

function envVarNumber(key, fallback) {
  const v = Number(envVar(key, fallback));
  return Number.isFinite(v) ? v : fallback;
}

const dbUrl = envVar('ESENZIAT_DATABASE_URL', envVar('DATABASE_URL', 'postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat'));
// Migrations live inside this package so their `kysely` imports resolve against
// packages/db/node_modules in a pnpm workspace (bare imports from the old
// repository-root database/migrations folder could not be resolved at runtime).
const migrationsDir = envVar('ESENZIAT_MIGRATIONS_DIR', path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations'));

/**
 * Kysely 0.28 imports migration files by bare path, which the Node ESM loader rejects
 * on Windows ("Received protocol c:"). This provider does the same directory scan but
 * imports through a file:// URL.
 */
class FileUrlMigrationProvider {
  constructor(migrationFolder) {
    this.migrationFolder = migrationFolder;
  }

  async getMigrations() {
    const migrations = {};
    const files = await fs.promises.readdir(this.migrationFolder);

    for (const fileName of files) {
      const isMigrationFile =
        fileName.endsWith(".js") ||
        (fileName.endsWith(".ts") && !fileName.endsWith(".d.ts")) ||
        fileName.endsWith(".mjs") ||
        (fileName.endsWith(".mts") && !fileName.endsWith(".d.mts"));
      if (!isMigrationFile) continue;

      const modulePath = pathToFileURL(path.join(this.migrationFolder, fileName)).href;
      const loaded = await import(modulePath);
      const migration = typeof loaded.default?.up === "function" ? loaded.default : loaded;
      if (typeof migration?.up !== "function") continue;

      migrations[fileName.substring(0, fileName.lastIndexOf("."))] = migration;
    }

    return migrations;
  }
}

async function main() {
  console.log('[esenziat-db] running migrations from:', migrationsDir);

  const dialect = new PostgresDialect({
    pool: new Pool({
      connectionString: dbUrl,
      min: envVarNumber('ESENZIAT_DATABASE_POOL_MIN', 2),
      max: envVarNumber('ESENZIAT_DATABASE_POOL_MAX', 10),
    }),
  });

  const db = new Kysely({
    dialect,
    log: process.env.ESENZIAT_DATABASE_LOG_QUERIES === '0' ? [] : ['query', 'error'],
  });

  const migrator = new Migrator({
    db,
    provider: new FileUrlMigrationProvider(migrationsDir),
  });

  const result = await migrator.migrateToLatest();

  const executedCount = (result.results ?? []).filter((m) => m.status === 'Success').length;
  const failedCount = (result.results ?? []).filter((m) => m.status === 'Error').length;

  console.log(
    '[esenziat-db] migrations complete. executed=%d, failed=%d',
    executedCount,
    failedCount,
  );

  for (const m of result.results ?? []) {
    if (m.status === 'Error') {
      console.error('[esenziat-db] migration failed:', m.migrationName, m.error);
    } else if (m.status === 'Success') {
      console.log('[esenziat-db] applied:', m.migrationName);
    }
  }

  await db.destroy();
}

main().catch((err) => {
  console.error('[esenziat-db] migration failed:', err);
  process.exitCode = 1;
});
