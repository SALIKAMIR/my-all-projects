#!/usr/bin/env node
/**
 * Product registry builder — discovery, validation and projection.
 *
 * Source of truth for product metadata: applications/<app>/essenziat.product.json
 * Source of truth for identity/ownership: sync/projects.json
 * Source of truth for integration contracts: platform/integration/registry.json
 *
 * Everything else is generated and must never be hand-edited:
 *   platform/products/registry.json          internal registry (all fields)
 *   platform/products/public-catalog.json    sanitised catalog for the public website
 *   showcase/products.js                     developer showcase data (window.ESSENZIAT_PRODUCTS)
 *
 * Usage:
 *   node platform/products/build.mjs            write the generated artefacts
 *   node platform/products/build.mjs --check    fail if any artefact is stale
 *
 * Dependency-free on purpose: discovery must work before any install.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const APPS_DIR = join(ROOT, 'applications')

export const LIFECYCLES = ['in-development', 'preview', 'beta', 'available', 'maintenance', 'discontinued']
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const VERSION_PATTERN = /^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/
const ACCENT_PATTERN = /^#[0-9a-fA-F]{6}$/

const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'build', 'coverage', '.git', '.wrangler', '.freebuff',
  '.postgres', 'run', 'logs', '.next', 'out',
])
const CODE_EXT = /\.(mjs|cjs|js|jsx|ts|tsx)$/

const FRONTEND_CANDIDATES = [
  'frontend/src/main.tsx', 'frontend/src/main.ts', 'frontend/src/main.jsx', 'frontend/src/main.js',
  'frontend/index.html', 'frontend/src/App.tsx', 'src/main.tsx', 'src/main.ts',
]
const BACKEND_CANDIDATES = [
  'backend/src/index.ts', 'backend/src/server.ts', 'backend/src/app.ts', 'backend/index.js',
  'backend/server.js', 'backend/src/index.js', 'worker/index.ts', 'src/index.ts', 'src/server.ts',
]

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

const toPosix = (value) => value.split(sep).join('/')

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) walk(full, files)
    else files.push(full)
  }
  return files
}

function firstExisting(dir, candidates) {
  for (const candidate of candidates) {
    if (existsSync(join(dir, candidate))) return candidate
  }
  return null
}

/** Derives the real commands from the application's own package.json. */
function deriveCommands(dir, workspace, scripts) {
  const manifestPath = join(dir, 'package.json')
  if (!existsSync(manifestPath)) {
    return { install: null, build: null, typecheck: null, test: null, dev: null, ci: null }
  }
  const install = existsSync(join(dir, 'package-lock.json'))
    ? `npm ci --prefix ${workspace}`
    : `npm install --prefix ${workspace}`
  return {
    install,
    build: scripts.build ? `npm run build --prefix ${workspace}` : null,
    typecheck: scripts.typecheck || scripts.lint ? `npm run ${scripts.typecheck ? 'typecheck' : 'lint'} --prefix ${workspace}` : null,
    test: scripts.test ? `npm run test --prefix ${workspace}` : null,
    dev: scripts.dev ? `npm run dev --prefix ${workspace}` : null,
    ci: Boolean(scripts.build || scripts.test || scripts.typecheck || scripts.lint),
  }
}

/** Scans real imports so dependency declarations are observed, not asserted. */
function scanDependencies(dir, knownPackages, knownPlatformModules) {
  const shared = new Set()
  const platform = new Set()
  for (const file of walk(dir)) {
    if (!CODE_EXT.test(file)) continue
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/@essenziat\/([a-z0-9-]+)/g)) {
      if (knownPackages.has(match[1])) shared.add(match[1])
    }
    for (const match of source.matchAll(/platform\/([a-z-]+)/g)) {
      if (knownPlatformModules.has(match[1])) platform.add(match[1])
    }
  }
  return { sharedPackages: [...shared].sort(), platformServices: [...platform].sort() }
}

function validateManifest(manifest, { file, projects, integrationById, seenIds, seenSlugs, errors }) {
  const label = toPosix(relative(ROOT, file))
  const push = (message) => errors.push(`${label}: ${message}`)

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    push('must be a JSON object')
    return
  }
  if (manifest.manifestVersion !== 1) push('manifestVersion must be 1')

  for (const field of ['id', 'slug', 'name', 'tagline', 'description', 'category', 'version']) {
    if (typeof manifest[field] !== 'string' || manifest[field].trim() === '') push(`${field} is required`)
  }
  if (manifest.id && !ID_PATTERN.test(manifest.id)) push('id must be lowercase kebab-case')
  if (manifest.slug && !ID_PATTERN.test(manifest.slug)) push('slug must be lowercase kebab-case')
  if (manifest.slug && manifest.slug.length > 64) push('slug must be 64 characters or fewer')
  if (manifest.version && !VERSION_PATTERN.test(manifest.version)) push('version must be semver')
  if (manifest.lifecycle && !LIFECYCLES.includes(manifest.lifecycle)) {
    push(`lifecycle must be one of ${LIFECYCLES.join(', ')}`)
  }
  if (!manifest.brand || !ACCENT_PATTERN.test(manifest.brand?.accent ?? '')) {
    push('brand.accent must be a #rrggbb colour')
  }
  if (!Array.isArray(manifest.industries) || manifest.industries.length === 0) {
    push('industries must be a non-empty array')
  }
  if (typeof manifest.visibility?.public !== 'boolean') push('visibility.public must be boolean')

  if (manifest.id) {
    if (seenIds.has(manifest.id)) push(`id ${manifest.id} is declared twice`)
    seenIds.add(manifest.id)
    if (!projects.some((project) => project.id === manifest.id)) {
      push(`id ${manifest.id} is not registered in sync/projects.json`)
    }
    if (!integrationById.has(manifest.id)) {
      push(`id ${manifest.id} has no entry in platform/integration/registry.json`)
    }
  }
  if (manifest.slug) {
    if (seenSlugs.has(manifest.slug)) push(`slug ${manifest.slug} is declared twice`)
    seenSlugs.add(manifest.slug)
  }
  if (manifest.visibility?.public === true) {
    if (!manifest.tagline || manifest.tagline.length < 10) push('public products need a tagline of 10+ characters')
    if (!manifest.description || manifest.description.length < 40) push('public products need a description of 40+ characters')
    if (manifest.lifecycle === 'discontinued') push('a discontinued product cannot be public')
  }
  if (manifest.visibility?.demoUrl && !/^https:\/\//.test(manifest.visibility.demoUrl)) {
    push('visibility.demoUrl must be https')
  }

  // A manifest must never carry a credential-shaped value.
  const serialised = JSON.stringify(manifest)
  if (/(sk_live_|sk_test_|BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16})/.test(serialised)) {
    push('manifest appears to contain a credential')
  }
}

export function build({ write = true } = {}) {
  const errors = []
  const projects = readJson(join(ROOT, 'sync', 'projects.json')).projects
  const integration = readJson(join(ROOT, 'platform', 'integration', 'registry.json'))
  const integrationById = new Map(integration.applications.map((app) => [app.id, app]))

  const knownPackages = new Set(
    readdirSync(join(ROOT, 'shared', 'packages'))
      .filter((entry) => existsSync(join(ROOT, 'shared', 'packages', entry, 'package.json')))
      .map((entry) => {
        const name = readJson(join(ROOT, 'shared', 'packages', entry, 'package.json')).name ?? ''
        return name.replace(/^@essenziat\//, '') || entry
      }),
  )
  const knownPlatformModules = new Set(
    readdirSync(join(ROOT, 'platform')).filter((entry) => statSync(join(ROOT, 'platform', entry)).isDirectory()),
  )

  const appDirs = readdirSync(APPS_DIR)
    .filter((entry) => statSync(join(APPS_DIR, entry)).isDirectory())
    .sort()

  const manifests = []
  const seenIds = new Set()
  const seenSlugs = new Set()

  for (const app of appDirs) {
    const dir = join(APPS_DIR, app)
    const file = join(dir, 'essenziat.product.json')
    if (!existsSync(file)) {
      // Fail loudly: an application that is invisible to the registry is a governance bug.
      errors.push(
        `applications/${app}: missing essenziat.product.json — add a manifest so the product is discoverable (new products are never auto-published)`,
      )
      continue
    }
    const manifest = readJson(file)
    validateManifest(manifest, { file, projects, integrationById, seenIds, seenSlugs, errors })
    manifests.push({ manifest, dir, app })
  }

  for (const manifest of manifests) {
    const project = projects.find((entry) => entry.id === manifest.manifest.id)
    const workspace = toPosix(relative(ROOT, manifest.dir))
    if (project && project.kind === 'application' && project.path !== workspace) {
      errors.push(`${manifest.manifest.id}: sync/projects.json maps it to ${project.path}, not ${workspace}`)
    }
  }

  if (errors.length) {
    return { errors, products: [] }
  }

  const products = manifests
    .map(({ manifest, dir }) => {
      const workspace = toPosix(relative(ROOT, dir))
      const pkgPath = join(dir, 'package.json')
      const pkg = existsSync(pkgPath) ? readJson(pkgPath) : {}
      const scripts = pkg.scripts ?? {}
      const integrationEntry = integrationById.get(manifest.id)
      const database = integrationEntry.database
      const dependencies = scanDependencies(dir, knownPackages, knownPlatformModules)

      return {
        id: manifest.id,
        slug: manifest.slug,
        name: manifest.name,
        tagline: manifest.tagline,
        description: manifest.description,
        category: manifest.category,
        industries: manifest.industries,
        brand: { accent: manifest.brand.accent, logo: manifest.brand.logo ?? null },
        version: manifest.version,
        lifecycle: manifest.lifecycle,
        visibility: {
          public: manifest.visibility.public,
          demoUrl: manifest.visibility.demoUrl ?? null,
          documentationUrl: manifest.visibility.documentationUrl ?? null,
        },
        ownership: {
          team: manifest.ownership?.team ?? 'ESSENZIAT DIGITAL',
          repository: manifest.ownership?.repository ?? 'workspace',
        },
        source: { workspace },
        runtime: {
          kind: integrationEntry.runtime,
          apiBasePath: integrationEntry.apiBasePath,
          healthPath: integrationEntry.healthPath,
          packageName: pkg.name ?? null,
          entrypoints: {
            frontend: firstExisting(dir, FRONTEND_CANDIDATES),
            backend: firstExisting(dir, BACKEND_CANDIDATES),
          },
        },
        database: {
          engine: database.engine,
          fallbackEngine: database.fallbackEngine ?? null,
          binding: database.binding,
          scope: database.scope,
          ownedTables: database.ownedTables,
        },
        capabilities: {
          provides: integrationEntry.capabilities,
          consumes: integrationEntry.consumes,
          publishes: integrationEntry.publishes,
        },
        dependencies: {
          sharedPackages: dependencies.sharedPackages,
          platformServices: dependencies.platformServices,
        },
        integrationStatus: integrationEntry.integrationStatus,
        commands: deriveCommands(dir, workspace, scripts),
        deployment: {
          environments: manifest.deployment?.environments ?? ['local'],
          targets: manifest.deployment?.targets ?? [],
        },
        notes: integrationEntry.notes ?? null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  // Products owned by a separate repository are gitignored here, so a fresh clone
  // (and CI) has no directory to discover. Carry their committed entry forward so the
  // generated artefacts stay identical everywhere; a local checkout that does have the
  // source always wins because its id is already present.
  const previousPath = join(HERE, 'registry.json')
  const external = []
  if (existsSync(previousPath)) {
    try {
      for (const entry of readJson(previousPath).products ?? []) {
        const present = products.some((product) => product.id === entry.id)
        const dir = entry.source?.workspace ? join(ROOT, entry.source.workspace) : null
        const separateRepository = entry.ownership?.repository === 'own'
        if (!present && separateRepository && dir && !existsSync(dir)) external.push(entry)
      }
    } catch {
      // A malformed previous registry is reported by validation, not hidden here.
    }
  }
  if (external.length) {
    products.push(...external)
    products.sort((a, b) => a.name.localeCompare(b.name))
  }

  const registry = {
    schemaVersion: 1,
    generatedFrom: 'applications/*/essenziat.product.json',
    note: 'Generated file. Edit the per-application manifest and run node platform/products/build.mjs. Never edit this file or any website component to add a product.',
    productCount: products.length,
    products,
  }

  const publicCatalog = {
    schemaVersion: 1,
    note: 'Generated file. Sanitised projection for the public website: no local paths, build commands, repository mapping, health endpoints or internal contracts.',
    products: products
      .filter((product) => product.visibility.public)
      .map((product) => ({
        id: product.id,
        slug: product.slug,
        name: product.name,
        tagline: product.tagline,
        description: product.description,
        category: product.category,
        industries: product.industries,
        brand: product.brand,
        version: product.version,
        lifecycle: product.lifecycle,
        demoUrl: product.visibility.demoUrl,
        documentationUrl: product.visibility.documentationUrl,
      })),
  }

  const showcaseData = {
    schemaVersion: 1,
    note: 'Generated file. Developer showcase projection written by node platform/products/build.mjs.',
    products: products
      .filter((product) => product.visibility.public)
      .map((product) => ({
        id: product.id,
        slug: product.slug,
        name: product.name,
        tagline: product.tagline,
        description: product.description,
        category: product.category,
        industries: product.industries,
        accent: product.brand.accent,
        version: product.version,
        lifecycle: product.lifecycle,
        runtime: product.runtime.kind,
        database: product.database.engine,
        namespace: product.capabilities.provides.length ? product.capabilities.provides[0].split('.')[0] : null,
        capabilities: product.capabilities.provides,
        workspace: product.source.workspace,
        devCommand: product.commands.dev,
        installCommand: product.commands.install,
        notes: product.notes,
      })),
  }

  const targets = [
    {
      file: join(HERE, 'registry.json'),
      content: `${JSON.stringify(registry, null, 2)}\n`,
    },
    {
      file: join(HERE, 'public-catalog.json'),
      content: `${JSON.stringify(publicCatalog, null, 2)}\n`,
    },
    {
      file: join(ROOT, 'showcase', 'products.js'),
      content: `/* Generated by platform/products/build.mjs — do not edit. */\nwindow.ESSENZIAT_PRODUCTS = ${JSON.stringify(showcaseData, null, 2)};\n`,
    },
  ]

  const stale = []
  for (const target of targets) {
    const current = existsSync(target.file) ? readFileSync(target.file, 'utf8') : null
    if (current !== target.content) {
      stale.push(toPosix(relative(ROOT, target.file)))
      if (write) writeFileSync(target.file, target.content)
    }
  }

  return { errors, products, stale, wrote: write, external: external.map((product) => product.id) }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (invokedDirectly) {
  const check = process.argv.includes('--check')
  const result = build({ write: !check })

  if (result.errors.length) {
    console.error(`[products] ${result.errors.length} error(s):`)
    for (const error of result.errors) console.error(`  ✗ ${error}`)
    process.exit(1)
  }

  if (check) {
    if (result.stale.length) {
      console.error('[products] generated artefacts are stale:')
      for (const file of result.stale) console.error(`  ✗ ${file}`)
      console.error('  run: node platform/products/build.mjs')
      process.exit(1)
    }
    console.log(`[products] ${result.products.length} products registered, generated artefacts are current`)
    if (result.external.length) {
      console.log(`  external (source in a separate repository, not in this checkout): ${result.external.join(', ')}`)
    }
  } else {
    console.log(`[products] ${result.products.length} products registered`)
    if (result.external.length) {
      console.log(`  external (source in a separate repository, not in this checkout): ${result.external.join(', ')}`)
    }
    for (const file of result.stale) console.log(`  wrote ${file}`)
    if (!result.stale.length) console.log('  generated artefacts already current')
  }
}
