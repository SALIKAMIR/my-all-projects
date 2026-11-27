#!/usr/bin/env node
/**
 * Assembles a self-contained source bundle for ONE application, together with the
 * exact shared packages it imports and a rewritten manifest, so the extracted
 * directory builds without the rest of the ecosystem.
 *
 * Usage:
 *   node project-export/export.mjs --list
 *   node project-export/export.mjs --app inventory-management [--out export/inventory-management] [--force]
 *
 * No archives are produced: the bundle is a plain directory that can be zipped by
 * whoever distributes it.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS_DIR = join(ROOT, 'applications')
const SHARED_DIR = join(ROOT, 'shared', 'packages')
const PLATFORM_DIR = join(ROOT, 'platform')

const EXCLUDED_DIRS = new Set([
  'node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.postgres', 'run',
  '.data', 'test-results', 'logs', '.turbo', '.next', '.freebuff',
])
const EXCLUDED_FILES = new Set(['.env', '.env.local', '.env.production', '.env.development', 'dev.log'])

const PLATFORM_ENTRY = {
  '@essenziat/integration-registry': 'integration',
  '@essenziat/platform-gateway': 'api-gateway',
  '@essenziat/platform-identity': 'identity',
  '@essenziat/platform-security': 'security',
  '@essenziat/platform-events': 'event-system',
  '@essenziat/platform-configuration': 'configuration',
  '@essenziat/platform-organization': 'organization',
}

const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/
const IMPORT = /(?:from\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    if (EXCLUDED_DIRS.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, files)
    else files.push(full)
  }
  return files
}

function importedPackages(dir) {
  const found = new Set()
  for (const file of walk(dir)) {
    if (!SOURCE.test(file)) continue
    const source = readFileSync(file, 'utf8')
    let match
    while ((match = IMPORT.exec(source))) {
      const specifier = match[1]
      if (specifier.startsWith('@essenziat/') && existsSync(join(SHARED_DIR, specifier.slice('@essenziat/'.length)))) {
        found.add(specifier)
      }
      if (PLATFORM_ENTRY[specifier]) found.add(specifier)
    }
    IMPORT.lastIndex = 0
  }
  return found
}

/**
 * Local `file:` dependencies declared by any manifest in the application. Declared
 * dependencies are included even when nothing imports them yet, so the bundle never
 * ships a manifest pointing at a package that is not inside the bundle.
 */
function declaredLocalPackages(appDir) {
  const found = new Map()
  for (const manifestPath of walk(appDir).filter((file) => file.endsWith('package.json'))) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    for (const [name, version] of Object.entries({ ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) })) {
      if (!String(version).startsWith('file:')) continue
      const target = resolve(dirname(manifestPath), String(version).slice('file:'.length))
      if (existsSync(join(target, 'package.json'))) found.set(name, target)
    }
  }
  return found
}

/** Shared packages can depend on other shared packages: pull the closure. */
function sharedClosure(initial) {
  const seen = new Map()
  const queue = [...initial]
  while (queue.length) {
    const name = queue.pop()
    if (seen.has(name)) continue
    const shortName = name.slice('@essenziat/'.length)
    const dir = PLATFORM_ENTRY[name] ? join(PLATFORM_DIR, PLATFORM_ENTRY[name]) : join(SHARED_DIR, shortName)
    if (!existsSync(dir)) continue
    seen.set(name, dir)
    for (const dependency of importedPackages(dir)) queue.push(dependency)
  }
  return seen
}

function copyTree(from, to, { stripDbData = false } = {}) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from)) {
    if (EXCLUDED_DIRS.has(entry) || EXCLUDED_FILES.has(entry)) continue
    const source = join(from, entry)
    const target = join(to, entry)

    if (statSync(source).isDirectory()) {
      // Runtime databases and development state are never part of a distribution.
      if (entry === 'data' || entry === 'database-data') {
        if (stripDbData) {
          mkdirSync(target, { recursive: true })
          writeFileSync(join(target, 'README.md'), '# Runtime data\n\nThis directory holds the application runtime database and is intentionally empty in a source export.\n')
          continue
        }
      }
      copyTree(source, target, { stripDbData })
      continue
    }
    if (/(^|\/)nexus\.db|\.db-wal$|\.db-shm$/.test(source)) continue
    cpSync(source, target)
  }
}

function listApps() {
  return readdirSync(APPS_DIR)
    .filter((entry) => existsSync(join(APPS_DIR, entry, 'package.json')))
    .sort()
}

function exportApp(appId, outDir, { force = false } = {}) {
  const appDir = join(APPS_DIR, appId)
  if (!existsSync(appDir)) throw new Error(`Unknown application: ${appId}`)
  if (existsSync(outDir) && !force) throw new Error(`${relative(ROOT, outDir)} already exists (use --force)`)
  if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true })

  const manifest = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
  const required = sharedClosure([...importedPackages(appDir), ...declaredLocalPackages(appDir).keys()])

  copyTree(appDir, outDir, { stripDbData: true })

  for (const [name, dir] of required) {
    const target = PLATFORM_ENTRY[name]
      ? join(outDir, 'platform', PLATFORM_ENTRY[name])
      : join(outDir, 'shared', 'packages', name.slice('@essenziat/'.length))
    copyTree(dir, target)
  }

  /** Where a shared package or platform module lives inside the bundle. */
  const bundledLocation = (name, dir) =>
    PLATFORM_ENTRY[name]
      ? join(outDir, 'platform', PLATFORM_ENTRY[name])
      : join(outDir, 'shared', 'packages', name.slice('@essenziat/'.length))

  // Rewrite every local package reference to the bundle layout. The original path is
  // mapped through the package name, not copied verbatim: `../../shared/packages/x`
  // outside the ecosystem means nothing once the bundle is extracted elsewhere.
  const rewrite = (manifestPath, ownerPackage) => {
    const data = JSON.parse(readFileSync(manifestPath, 'utf8'))
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
      for (const [name, version] of Object.entries(data[field] ?? {})) {
        if (!String(version).startsWith('file:')) continue
        if (ownerPackage && required.has(name)) {
          const rel = relative(dirname(manifestPath), bundledLocation(name, required.get(name))).split(sep).join('/')
          data[field][name] = `file:${rel.startsWith('.') ? rel : `./${rel}`}`
          continue
        }
        const absolute = resolve(dirname(manifestPath), String(version).slice('file:'.length))
        if (!existsSync(absolute)) {
          // Unresolvable local reference: surface it instead of shipping a broken manifest.
          throw new Error(`${relative(ROOT, manifestPath)}: cannot map local dependency ${name} (${version}) into the bundle`)
        }
        const rel = relative(dirname(manifestPath), absolute).split(sep).join('/')
        data[field][name] = `file:${rel.startsWith('.') ? rel : `./${rel}`}`
      }
    }
    writeFileSync(manifestPath, `${JSON.stringify(data, null, 2)}\n`)
  }

  // Every manifest inside the bundle (root, workspaces, shared packages) is rewritten,
  // because a nested workspace can reference a shared package by its own relative path.
  for (const manifestPath of walk(outDir).filter((file) => file.endsWith('package.json'))) {
    rewrite(manifestPath, true)
  }

  writeFileSync(
    join(outDir, 'EXPORT-MANIFEST.json'),
    `${JSON.stringify({
      application: appId,
      packageName: manifest.name,
      exportedFrom: 'essenziat-digital-engineering-ecosystem',
      sharedPackages: [...required.keys()].filter((name) => !PLATFORM_ENTRY[name]),
      platformModules: [...required.keys()].filter((name) => PLATFORM_ENTRY[name]),
      excluded: ['node_modules', 'build output', 'runtime caches', '.env* secrets', 'runtime databases'],
      install: 'npm install (or the package manager named by the lockfile) inside this directory',
    }, null, 2)}\n`,
  )

  writeFileSync(
    join(outDir, 'INSTALL.md'),
    `# ${appId} — standalone source bundle\n\n` +
      `This directory is self-contained: shared packages live under \`shared/packages/\` and are\n` +
      `referenced through local \`file:\` dependencies, so no other application is required.\n\n` +
      `## Setup\n\n1. Read \`config/env.example\` and create your own environment file.\n` +
      `2. Install dependencies with the lockfile committed in this directory.\n` +
      `3. Apply the database migrations in \`database/\` (see the application README).\n` +
      `4. Run the development and build commands from the application \`package.json\`.\n\n` +
      `Runtime data, build output and secrets are intentionally not included.\n`,
  )

  const fileCount = walk(outDir).length
  console.log(`[export] ${appId} → ${relative(ROOT, outDir)} (${fileCount} files)`)
  console.log(`[export] shared packages: ${[...required.keys()].join(', ') || 'none'}`)
  return { appId, outDir, shared: [...required.keys()], fileCount }
}

const args = process.argv.slice(2)
const flag = (name) => {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

if (args.includes('--list')) {
  for (const app of listApps()) {
    const manifest = JSON.parse(readFileSync(join(APPS_DIR, app, 'package.json'), 'utf8'))
    const required = sharedClosure(importedPackages(join(APPS_DIR, app)))
    console.log(`${app.padEnd(28)} ${String(manifest.name).padEnd(28)} shared: ${[...required.keys()].join(', ') || '—'}`)
  }
} else {
  const app = flag('--app')
  if (!app) {
    console.error('Usage: node project-export/export.mjs --app <application> [--out <dir>] [--force]')
    process.exit(2)
  }
  const out = flag('--out') ? resolve(ROOT, flag('--out')) : join(ROOT, 'export', app)
  exportApp(app, out, { force: args.includes('--force') })
}
