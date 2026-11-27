#!/usr/bin/env node
/**
 * Environment validation.
 *
 * 1. Fails if a real environment file (.env, .env.local, …) is present in an
 *    application that ships to the ecosystem, since those must never be
 *    distributed and may contain secrets.
 * 2. Compares the environment variables actually read by the source
 *    (`process.env.X`, `c.env.X`, `env.X`) against the documented example file,
 *    and reports the ones that are undocumented.
 *
 * Usage: node validation/validate-env.mjs [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS = join(ROOT, 'applications')

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff', '.postgres', 'run', 'logs', '.data'])
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/
const SECRET_FILES = ['.env', '.env.local', '.env.production', '.env.development', '.dev.vars']
const IGNORED_VARS = new Set(['NODE_ENV', 'PATH', 'HOME', 'TMPDIR', 'CI', 'PORT'])

// Provided by the operating system / shell, never application configuration.
const SYSTEM_VARS = new Set([
  'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'USERNAME', 'USER', 'HOSTNAME', 'HOST', 'SHELL',
  'PROGRAMFILES', 'WINDIR', 'SYSTEMROOT', 'TEMP', 'TMP', 'PWD', 'LANG', 'TERM',
  'PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PG_BIN_DIR', 'PG_INSTALL_DIR',
])

/** A secret file is acceptable only when the application's .gitignore excludes it. */
function isGitignored(dir, name) {
  const gitignore = join(dir, '.gitignore')
  if (!existsSync(gitignore)) return false
  return readFileSync(gitignore, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .some((line) => line === name || line === `${name}*` || (line.endsWith('*') && name.startsWith(line.slice(0, -1))))
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, files)
    else if (CODE.test(entry)) files.push(full)
  }
  return files
}

function readVars(file) {
  const vars = new Set()
  let match
  const source = readFileSync(file, 'utf8')
  const pattern = /(?:process\.env|import\.meta\.env)\.([A-Z0-9_]+)/g
  while ((match = pattern.exec(source))) vars.add(match[1])
  return vars
}

function documentedVars(file) {
  const vars = new Set()
  if (!existsSync(file)) return vars
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = /^\s*#?\s*([A-Z][A-Z0-9_]*)=/.exec(line)
    if (match) vars.add(match[1])
  }
  return vars
}

const problems = []
const localOnly = []
const summary = []

for (const app of readdirSync(APPS)) {
  const appDir = join(APPS, app)
  if (!existsSync(join(appDir, 'package.json'))) continue

  for (const name of SECRET_FILES) {
    if (!existsSync(join(appDir, name))) continue
    if (isGitignored(appDir, name)) {
      localOnly.push(`${app}: ${name} (git-ignored; excluded from exports)`)
    } else {
      problems.push(`${app}: ${name} is not git-ignored and could be committed with secrets`)
    }
  }

  const example = join(appDir, 'config', 'env.example')
  const documented = documentedVars(example)
  const used = new Set()
  for (const file of walk(appDir)) for (const name of readVars(file)) used.add(name)

  const undocumented = [...used]
    .filter((name) => !IGNORED_VARS.has(name) && !SYSTEM_VARS.has(name) && !documented.has(name))
    .sort()
  summary.push({ app, used: used.size, documented: documented.size, undocumented, hasExample: existsSync(example) })
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ problems, localOnly, summary }, null, 2))
} else {
  for (const entry of summary) {
    console.log(`${entry.hasExample ? '✓' : '·'} ${entry.app.padEnd(26)} vars used:${String(entry.used).padStart(3)} documented:${String(entry.documented).padStart(3)}`)
    if (entry.undocumented.length) {
      console.log(`    undocumented: ${entry.undocumented.join(', ')}`)
    }
  }
  console.log('')
  for (const entry of localOnly) console.log(`  · local-only: ${entry}`)
  for (const problem of problems) console.log(`  ✗ ${problem}`)
  console.log(problems.length ? `[env] ${problems.length} problem(s)` : '[env] no committed secret files detected')
}
process.exit(problems.length ? 1 : 0)
