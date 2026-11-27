#!/usr/bin/env node
/**
 * Ecosystem inventory: files, lines of code, entry points, manifests and
 * database artefacts per application. Used by the documentation and by the
 * final architecture review, so it derives everything from the filesystem.
 *
 * Usage: node scripts/inventory.mjs [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS = join(ROOT, 'applications')

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff', '.postgres', 'run', 'logs'])
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|sql|css)$/

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, files)
    else files.push(full)
  }
  return files
}

function countLines(file) {
  const text = readFileSync(file, 'utf8')
  return text.length === 0 ? 0 : text.split('\n').length
}

function largest(files, limit = 8) {
  return files
    .filter((file) => CODE.test(file))
    .map((file) => ({ file: relative(ROOT, file).split(sep).join('/'), lines: countLines(file) }))
    .sort((a, b) => b.lines - a.lines)
    .slice(0, limit)
}

function inventoryApp(app) {
  const dir = join(APPS, app)
  const files = walk(dir)
  const manifestPath = join(dir, 'package.json')
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
  const scripts = manifest.scripts ?? {}

  const codeFiles = files.filter((file) => CODE.test(file))
  const totalLines = codeFiles.reduce((sum, file) => sum + countLines(file), 0)

  return {
    id: app,
    packageName: manifest.name ?? null,
    workspace: relative(ROOT, dir).split(sep).join('/'),
    files: files.length,
    codeFiles: codeFiles.length,
    linesOfCode: totalLines,
    frontendFiles: files.filter((file) => file.includes(`${sep}frontend${sep}`)).length,
    backendFiles: files.filter((file) => file.includes(`${sep}backend${sep}`)).length,
    databaseFiles: files.filter((file) => file.includes(`${sep}database${sep}`)).length,
    testFiles: files.filter((file) => file.includes(`${sep}tests${sep}`) || /\.test\./.test(file)).length,
    hasEnvExample: existsSync(join(dir, 'config', 'env.example')),
    hasLockfile: files.some((file) => /(^|[\\/])(package-lock\.json|pnpm-lock\.yaml|bun\.lock|yarn\.lock)$/.test(file)),
    entrypoints: {
      frontend: scriptValue(scripts, ['dev:web', 'dev'], 'vite'),
      backend: scriptValue(scripts, ['dev:api', 'start', 'dev'], 'node'),
    },
    scripts: Object.keys(scripts),
    dependencies: Object.keys(manifest.dependencies ?? {}).length,
    devDependencies: Object.keys(manifest.devDependencies ?? {}).length,
    largestFiles: largest(files),
  }
}

function scriptValue(scripts, keys, needle) {
  for (const key of keys) {
    const value = scripts[key]
    if (value && value.includes(needle)) return value
  }
  return null
}

const apps = readdirSync(APPS)
  .filter((entry) => existsSync(join(APPS, entry, 'package.json')))
  .sort()

const report = {
  generatedAt: new Date().toISOString(),
  applications: apps.map(inventoryApp),
  sharedPackages: readdirSync(join(ROOT, 'shared', 'packages'))
    .filter((entry) => existsSync(join(ROOT, 'shared', 'packages', entry, 'package.json')))
    .sort(),
  platformModules: readdirSync(join(ROOT, 'platform')).filter((entry) => statSync(join(ROOT, 'platform', entry)).isDirectory()),
  tooling: readdirSync(join(ROOT, 'tooling')).filter((entry) => !entry.startsWith('.') && entry !== 'node_modules'),
}

writeFileSync(join(ROOT, 'tooling', 'inventory.json'), `${JSON.stringify(report, null, 2)}\n`)

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2))
} else {
  console.log('app                          files  code  loc   fe   be  db  tests  env  lock')
  for (const app of report.applications) {
    console.log(
      [
        app.id.padEnd(28),
        String(app.files).padStart(5),
        String(app.codeFiles).padStart(5),
        String(app.linesOfCode).padStart(6),
        String(app.frontendFiles).padStart(4),
        String(app.backendFiles).padStart(4),
        String(app.databaseFiles).padStart(3),
        String(app.testFiles).padStart(6),
        app.hasEnvExample ? ' yes ' : '  no ',
        app.hasLockfile ? 'yes' : 'no ',
      ].join(' '),
    )
  }
  console.log(`\nshared packages: ${report.sharedPackages.length} · platform modules: ${report.platformModules.length}`)
  console.log('written: tooling/inventory.json')
}
