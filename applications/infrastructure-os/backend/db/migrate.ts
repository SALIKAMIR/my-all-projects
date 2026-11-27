import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDb, withTransaction } from './client.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', '..', 'database', 'migrations');

export async function runMigrations(log = false): Promise<string[]> {
  await initDb();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const applied = new Set(
    (await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name),
  );

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    await withTransaction(async (tx) => {
      await tx.exec(sql);
      await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    newlyApplied.push(file);
    if (log) console.log(`[migrate] applied ${file}`);
  }
  if (log) {
    console.log(
      newlyApplied.length
        ? `[migrate] ${newlyApplied.length} migration(s) applied`
        : '[migrate] database is up to date',
    );
  }
  return newlyApplied;
}

export async function migrationStatus(): Promise<{ applied: string[]; pending: string[] }> {
  await initDb();
  await db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  const applied = (
    await db.query<{ name: string }>('SELECT name FROM schema_migrations ORDER BY name')
  ).rows.map((r) => r.name);
  const appliedSet = new Set(applied);
  return { applied, pending: files.filter((file) => !appliedSet.has(file)) };
}

const isDirectRun = process.argv[1]
  ? fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  : false;

if (isDirectRun) {
  runMigrations(true)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('[migrate] failed:', error);
      process.exit(1);
    });
}
