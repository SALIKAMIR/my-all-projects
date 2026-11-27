#!/usr/bin/env node
/**
 * Database validation.
 *
 * Checks, per application, against the real filesystem:
 *  - the declared engine matches the artefacts that actually exist
 *  - migration directories exist and contain ordered, unique migrations
 *  - runtime databases present in the tree are reported with their table counts
 *    (read-only; nothing is migrated, reset or modified)
 *
 * Usage: node validation/validate-databases.mjs [--json]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS = join(ROOT, 'applications')

const MIGRATION_DIRS = ['database/migrations', 'database/prisma/migrations', 'migrations', 'prisma/migrations']
const RUNTIME_DB_PATTERNS = [/\.db$/, /\.sqlite$/, /\.sqlite3$/]

function findMigrationDirs(appDir) {
  return MIGRATION_DIRS.map((path) => join(appDir, path)).filter((dir) => existsSync(dir))
}

function migrationFiles(dir) {
  return readdirSync(dir)
    .filter((entry) => statSync(join(dir, entry)).isDirectory() || /\.(sql|ts|js|cjs|mjs)$/.test(entry))
    .sort()
}

function findFiles(dir, predicate, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.git', '.wrangler', 'dist', 'build'].includes(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) findFiles(full, predicate, acc)
    else if (predicate(entry)) acc.push(full)
  }
  return acc
}

function sqliteTableCount(file) {
  try {
    const db = new DatabaseSync(file, { readOnly: true })
    const row = db.prepare("SELECT count(*) AS count FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get()
    db.close()
    return row?.count ?? 0
  } catch (error) {
    return `unreadable: ${error.message}`
  }
}

const registry = JSON.parse(readFileSync(join(ROOT, 'platform', 'integration', 'registry.json'), 'utf8'))
const problems = []
const warnings = []
const report = []

for (const app of registry.applications) {
  const appDir = join(APPS, app.id)
  if (!existsSync(appDir)) continue

  const migrationDirs = findMigrationDirs(appDir)
  const migrations = migrationDirs.flatMap((dir) =>
    migrationFiles(dir).map((name) => ({ dir: relative(ROOT, dir).replace(/\\/g, '/'), name })),
  )

  // Duplicate migration prefixes mean two histories diverged.
  const prefixes = new Map()
  for (const migration of migrations) {
    const prefix = /^(\d+)/.exec(migration.name)?.[1]
    if (!prefix) continue
    if (prefixes.has(prefix)) problems.push(`${app.id}: duplicate migration prefix ${prefix} (${prefixes.get(prefix)} and ${migration.name})`)
    else prefixes.set(prefix, migration.name)
  }

  const runtimeDatabases = findFiles(appDir, (name) => RUNTIME_DB_PATTERNS.some((pattern) => pattern.test(name))).map((file) => ({
    file: relative(ROOT, file).replace(/\\/g, '/'),
    tables: sqliteTableCount(file),
  }))

  const engine = app.database.engine
  // Any schema description counts as an artefact: versioned migrations, a declarative
  // schema (Prisma, single-file SQL) or a bundled DDL module.
  const schemaFiles = findFiles(appDir, (name) => /\.(sql|prisma)$/.test(name))
  const hasSchemaArtefacts = migrations.length > 0 || schemaFiles.length > 0

  if (engine !== 'none' && !hasSchemaArtefacts && runtimeDatabases.length === 0) {
    problems.push(`${app.id}: declares ${engine} but no migrations, schema files or runtime database were found`)
  }
  if (engine !== 'none' && migrations.length === 0 && schemaFiles.length > 0) {
    warnings.push(`${app.id}: no versioned migration history; schema is declarative (${schemaFiles.map((file) => relative(ROOT, file).replace(/\\/g, '/')).join(', ')})`)
  }
  if (engine === 'none' && (migrations.length > 0 || runtimeDatabases.length > 0)) {
    problems.push(`${app.id}: declares engine "none" but database artefacts exist`)
  }
  if (engine === 'cloudflare-d1' && !existsSync(join(appDir, 'wrangler.jsonc')) && !existsSync(join(appDir, 'wrangler.json'))) {
    problems.push(`${app.id}: declares Cloudflare D1 but has no wrangler configuration`)
  }

  report.push({ id: app.id, engine, scope: app.database.scope, migrationDirs: migrationDirs.length, migrations: migrations.length, runtimeDatabases })
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ report, problems }, null, 2))
} else {
  for (const entry of report) {
    const databases = entry.runtimeDatabases.map((db) => `${db.file} (${db.tables} tables)`).join(', ')
    console.log(
      `${entry.engine === 'none' ? '·' : '✓'} ${entry.id.padEnd(26)} ${entry.engine.padEnd(15)} migrations:${String(entry.migrations).padStart(3)} ${databases ? `| ${databases}` : ''}`,
    )
  }
  console.log('')
  for (const warning of warnings) console.log(`  · ${warning}`)
  for (const problem of problems) console.log(`  ✗ ${problem}`)
  console.log(problems.length ? `[database] ${problems.length} problem(s)` : '[database] OK — engine declarations match the artefacts on disk')
}
process.exit(problems.length ? 1 : 0)
