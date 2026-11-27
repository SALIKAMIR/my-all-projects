#!/usr/bin/env node
/**
 * Dependency inventory and hygiene checks across every application.
 *
 * Reports:
 *  - dependency duplication with conflicting versions
 *  - dependencies that are declared but never imported
 *  - imports of packages that are not declared
 *  - lockfile presence per application
 *
 * Usage: node dependency-management/analyze-dependencies.mjs [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff', '.postgres', 'run', 'logs'])
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/
const LOCKFILES = ['package-lock.json', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb', 'yarn.lock']
const NODE_BUILTINS = new Set([
  'assert', 'buffer', 'child_process', 'cluster', 'crypto', 'dgram', 'dns', 'events', 'fs', 'http',
  'http2', 'https', 'module', 'net', 'os', 'path', 'perf_hooks', 'process', 'querystring', 'readline',
  'stream', 'string_decoder', 'timers', 'tls', 'tty', 'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib',
  'sqlite', 'test',
])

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

function importSpecifiers(dir) {
  const specifiers = new Set()
  for (const file of walk(dir)) {
    const source = readFileSync(file, 'utf8')
    const patterns = [/(?:from\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g, /^\s*import\s+['"]([^'"]+)['"]/gm]
    for (const pattern of patterns) {
      let match
      while ((match = pattern.exec(source))) specifiers.add(match[1])
      pattern.lastIndex = 0
    }
  }
  return specifiers
}

function packageName(specifier) {
  if (!specifier || specifier.includes('${')) return null
  if (specifier.startsWith('.')) return null
  if (specifier.startsWith('@/') || specifier.startsWith('@shared/') || specifier.startsWith('@studio/')) return null
  if (specifier.startsWith('node:') || NODE_BUILTINS.has(specifier.split('/')[0])) return null
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

function manifests(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      if (existsSync(join(full, 'package.json')) || entry === 'apps') manifests(full, acc)
    } else if (entry === 'package.json') acc.push(full)
  }
  return acc
}

const apps = readdirSync(join(ROOT, 'applications'))
  .filter((entry) => existsSync(join(ROOT, 'applications', entry, 'package.json')))
  .sort()

// Every workspace package name across all applications: they are linked locally,
// never installed from a registry, so they are never "undeclared" or "unused".
const workspaceNames = new Set(
  apps.flatMap((app) => manifests(join(ROOT, 'applications', app)).map((file) => JSON.parse(readFileSync(file, 'utf8')).name)),
)

const versions = new Map()
const report = []

for (const app of apps) {
  const appDir = join(ROOT, 'applications', app)

  const appReport = { app, manifests: [], missing: [], unused: [], lockfile: null, conflicts: [] }
  appReport.lockfile = LOCKFILES.find((name) => existsSync(join(appDir, name))) ?? null

  for (const manifestPath of manifests(appDir)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const declared = {
      ...(manifest.dependencies ?? {}),
      ...(manifest.devDependencies ?? {}),
      ...(manifest.peerDependencies ?? {}),
    }
    appReport.manifests.push(relative(ROOT, manifestPath).replace(/\\/g, '/'))

    for (const [name, version] of Object.entries(declared)) {
      if (String(version).startsWith('file:')) continue
      if (!versions.has(name)) versions.set(name, new Map())
      versions.get(name).set(String(version), [...(versions.get(name).get(String(version)) ?? []), app])
    }

    // The application-root manifest is a private aggregator over workspaces: it declares
    // no dependencies of its own, so it is only used for version collection.
    if (dirname(manifestPath) === appDir) continue

    // Scan only the sources this manifest is responsible for, so frontend-only
    // dependencies are not reported as missing from a backend manifest.
    const manifestDir = dirname(manifestPath)
    const usedNames = new Set([...importSpecifiers(manifestDir)].map(packageName).filter(Boolean))

    for (const name of Object.keys(declared)) {
      if (workspaceNames.has(name) || name.startsWith('@essenziat/') || name.startsWith('@esenziat/')) continue
      if (!usedNames.has(name) && !isToolchainPackage(name)) appReport.unused.push(name)
    }
    for (const name of usedNames) {
      if (workspaceNames.has(name) || name.startsWith('@essenziat/') || name.startsWith('@esenziat/')) continue
      if (!(name in declared) && !appReport.missing.includes(name)) appReport.missing.push(name)
    }
  }

  report.push(appReport)
}

// Toolchain packages legitimately never appear in source imports.
function isToolchainPackage(name) {
  return (
    name.startsWith('@types/') ||
    name.startsWith('@vitejs/') ||
    name.startsWith('@tailwindcss/') ||
    name.startsWith('@cloudflare/') ||
    ['typescript', 'vite', 'wrangler', 'concurrently', 'tsx', 'esbuild', 'tailwindcss', 'postcss', 'autoprefixer', 'prisma', 'npm-run-all', 'nodemon', 'vitest', 'jest', 'jsdom', 'cross-env', 'electron', 'electron-builder', 'wait-on'].includes(name)
  )
}

const conflicts = [...versions.entries()]
  .filter(([, byVersion]) => byVersion.size > 1)
  .map(([name, byVersion]) => ({
    name,
    versions: [...byVersion.entries()].map(([version, owners]) => ({ version, apps: [...new Set(owners)] })),
  }))
  .filter((entry) => entry.versions.some((version) => version.apps.length > 1))

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ apps: report, crossAppVersionConflicts: conflicts }, null, 2))
} else {
  for (const app of report) {
    const notes = []
    if (app.missing.length) notes.push(`undeclared imports: ${app.missing.join(', ')}`)
    if (app.unused.length) notes.push(`unused declarations: ${app.unused.join(', ')}`)
    console.log(`${app.lockfile ? '✓' : '·'} ${app.app.padEnd(26)} manifests:${String(app.manifests.length).padStart(2)} lock:${app.lockfile ?? 'none'}`)
    for (const note of notes) console.log(`    ${note}`)
  }
  console.log(`\ncross-application version conflicts: ${conflicts.length}`)
  for (const conflict of conflicts.slice(0, 15)) {
    console.log(`  ${conflict.name}: ${conflict.versions.map((version) => `${version.version} (${version.apps.join(',')})`).join(' vs ')}`)
  }
}
