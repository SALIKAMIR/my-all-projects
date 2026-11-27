#!/usr/bin/env node
/**
 * Verifies that every relative, aliased and shared-package import in the
 * ecosystem resolves to a real file. This is the safety net for the directory
 * restructuring: if a move forgot an import, this fails.
 *
 * Usage: node validation/validate-imports.mjs [--json]
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, resolve, relative, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(TOOLING_DIR, '..', '..')

const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff',
  '.postgres', 'run', 'data', '.data', 'test-results', 'logs', 'export', '.turbo', '.next', 'export',
])
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json']
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])

const SHARED_PACKAGES = join(ROOT, 'shared', 'packages')

const PLATFORM_PACKAGES = {
  '@essenziat/integration-registry': join(ROOT, 'platform', 'integration', 'src', 'registry.ts'),
  '@essenziat/platform-gateway': join(ROOT, 'platform', 'api-gateway', 'src', 'index.ts'),
  '@essenziat/platform-identity': join(ROOT, 'platform', 'identity', 'src', 'index.ts'),
  '@essenziat/platform-security': join(ROOT, 'platform', 'security', 'src', 'index.ts'),
  '@essenziat/platform-events': join(ROOT, 'platform', 'event-system', 'src', 'index.ts'),
  '@essenziat/platform-configuration': join(ROOT, 'platform', 'configuration', 'src', 'index.ts'),
  '@essenziat/platform-organization': join(ROOT, 'platform', 'organization', 'src', 'index.ts'),
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const info = statSync(full)
    if (info.isDirectory()) walk(full, files)
    else if (SOURCE_EXTENSIONS.has(extname(entry))) files.push(full)
  }
  return files
}

function tryFile(base) {
  if (existsSync(base) && statSync(base).isFile()) return base
  // TypeScript source referenced with a build extension: './x.js' -> './x.ts'
  if (/.[cm]?jsx?$/.test(base)) {
    const stem = base.replace(/.[cm]?jsx?$/, '')
    for (const extension of ['.ts', '.tsx', '.mts', '.cts']) {
      if (existsSync(stem + extension)) return stem + extension
    }
  }
  for (const extension of EXTENSIONS) {
    const candidate = base + extension
    if (existsSync(candidate)) return candidate
  }
  for (const extension of EXTENSIONS) {
    const candidate = join(base, `index${extension}`)
    if (existsSync(candidate)) return candidate
  }
  return null
}

/** Strips comments so commented-out imports are not counted. */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const IMPORT_PATTERNS = [
  /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?[^'"]*?from\s*['"]([^'"]+)['"]/g,
  /(?:^|[\s;])import\s*['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
]

function extractSpecifiers(source) {
  const cleaned = stripComments(source)
  const specifiers = []
  for (const pattern of IMPORT_PATTERNS) {
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(cleaned))) {
      specifiers.push({ specifier: match[1], index: match.index })
    }
  }
  return specifiers
}

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length
}

export function appAliasRoots(appDir) {
  return [
    join(appDir, 'frontend', 'src'),
    join(appDir, 'frontend', 'building-studio', 'src'),
    join(appDir, 'shared'),
    join(appDir, 'src'),
  ]
}

const appLocalCache = new Map()

/** Maps <app>/shared package names (and <app>/packages/*) to their entry files. */
function appLocalPackages(appDir) {
  if (appLocalCache.has(appDir)) return appLocalCache.get(appDir)
  const map = {}
  const roots = [join(appDir, 'shared'), join(appDir, 'packages')]
  for (const root of roots) {
    if (!existsSync(root)) continue
    const candidates = [root]
    for (const entry of readdirSync(root)) {
      if (entry === 'node_modules' || entry === 'src') continue
      const child = join(root, entry)
      if (statSync(child).isDirectory()) candidates.push(child)
    }
    for (const candidate of candidates) {
      const packageFile = join(candidate, 'package.json')
      if (!existsSync(packageFile)) continue
      try {
        const manifest = JSON.parse(readFileSync(packageFile, 'utf8'))
        if (manifest.name) map[manifest.name] = join(candidate, 'src', 'index')
      } catch {
        // ignore malformed manifests; validate-manifests reports them
      }
    }
  }
  appLocalCache.set(appDir, map)
  return map
}

function resolveSpecifier(specifier, fromFile, appDir) {
  if (specifier.startsWith('.')) {
    return tryFile(resolve(dirname(fromFile), specifier))
  }

  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2)
    for (const base of [join(appDir, 'frontend', 'src'), join(appDir, 'src')]) {
      const found = tryFile(join(base, rest))
      if (found) return found
    }
    return null
  }

  if (specifier.startsWith('@shared/')) {
    const rest = specifier.slice('@shared/'.length)
    return tryFile(join(appDir, 'shared', rest))
  }

  if (specifier.startsWith('@studio/')) {
    const rest = specifier.slice('@studio/'.length)
    return tryFile(join(appDir, 'frontend', 'building-studio', 'src', rest))
  }

  if (PLATFORM_PACKAGES[specifier]) {
    return existsSync(PLATFORM_PACKAGES[specifier]) ? PLATFORM_PACKAGES[specifier] : null
  }

  // Application-local workspace package (e.g. @essenziat/shared inside one app).
  const appLocal = appLocalPackages(appDir)
  if (appLocal[specifier]) return tryFile(appLocal[specifier])

  if (specifier.startsWith('@essenziat/')) {
    const name = specifier.slice('@essenziat/'.length)
    const packageDir = join(SHARED_PACKAGES, name)
    if (existsSync(join(packageDir, 'package.json'))) return tryFile(join(packageDir, 'src', 'index'))
    return 'SHARED_PACKAGE_MISSING'
  }

  if (specifier.startsWith('@esenziat/')) {
    // Application-local workspace package; resolved by the app's package manager.
    return 'EXTERNAL'
  }

  return 'EXTERNAL'
}

export function validateImports({ roots } = {}) {
  const scanRoots = roots ?? [
    join(ROOT, 'applications'),
    join(ROOT, 'shared'),
    join(ROOT, 'platform'),
  ]

  const problems = []
  let checkedFiles = 0
  let checkedImports = 0

  for (const root of scanRoots) {
    for (const file of walk(root)) {
      const appDir = file.startsWith(join(ROOT, 'applications'))
        ? file.split(`${sep}applications${sep}`)[1].split(sep)[0]
        : null
      const appRoot = appDir ? join(ROOT, 'applications', appDir) : ROOT
      const source = readFileSync(file, 'utf8')
      checkedFiles += 1

      for (const { specifier, index } of extractSpecifiers(source)) {
        checkedImports += 1
        const resolved = resolveSpecifier(specifier, file, appRoot)
        if (resolved === 'EXTERNAL') continue
        if (resolved === 'SHARED_PACKAGE_MISSING') {
          problems.push({
            file: relative(ROOT, file),
            line: lineOf(source, index),
            specifier,
            reason: 'no shared package with that name',
          })
          continue
        }
        if (!resolved) {
          problems.push({
            file: relative(ROOT, file),
            line: lineOf(source, index),
            specifier,
            reason: 'unresolved',
          })
        }
      }
    }
  }

  return { checkedFiles, checkedImports, problems }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirectRun) {
  const { checkedFiles, checkedImports, problems } = validateImports()
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ checkedFiles, checkedImports, problems }, null, 2))
  } else {
    console.log(`[imports] ${checkedFiles} files, ${checkedImports} import specifiers checked`)
    for (const problem of problems) {
      console.log(`  ✗ ${problem.file}:${problem.line} → ${problem.specifier} (${problem.reason})`)
    }
    console.log(
      problems.length
        ? `[imports] FAILED with ${problems.length} unresolved import(s)`
        : '[imports] OK — every local import resolves',
    )
  }
  process.exit(problems.length ? 1 : 0)
}
