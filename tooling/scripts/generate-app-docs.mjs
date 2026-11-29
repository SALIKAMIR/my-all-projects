#!/usr/bin/env node
/**
 * Generates applications/<app>/docs/README.md from facts that can be read from the
 * repository: the registry, the application's package.json, its env template and the
 * files on disk. Application-specific limitations are supplied below because they are
 * engineering judgements, not facts derivable from the file tree.
 *
 * Usage: node scripts/generate-app-docs.mjs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLING_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(TOOLING_DIR, '..', '..')
const APPS = join(ROOT, 'applications')

const registry = JSON.parse(readFileSync(join(ROOT, 'platform', 'integration', 'registry.json'), 'utf8'))

/** Engineering judgement per application: what is genuinely unfinished. */
const LIMITATIONS = {
  'team-management': [
    'Form submissions are validated and acknowledged but never persisted: the Worker has no database binding.',
    'No automated tests exist for the Worker routes.',
    'Build and dependency install were not executed in this phase (dependencies are not installed in the tree).',
  ],
  'infrastructure-os': [
    'Runs login-free only from a loopback peer; any non-loopback request must authenticate.',
    'Role preview renders another role\'s UI from the same principal; it must never be extended into a permission switch.',
    'The building-studio modeler remains large and unsplit: `ModelerWorkspace.tsx` (~3.7k lines), `DesignStudioPage.tsx` (~2.9k), `assemblies.ts` (~2.3k), `model-scene.ts` (~1.2k), `modeler.css` (~2.5k). Their responsibilities are not separable without redesigning the editor.',
    'Build and dependency install were not executed in this phase.',
  ],
  'shopping-web': [
    'Browser-only storefront: no backend, no persistence, no orders or cart server-side.',
    '`App.jsx` (~3.3k lines) and `index.css` (~9.1k lines) were deliberately not split: the storefront is a single composed scene and splitting it would be a rewrite, not a refactor.',
    'No automated tests exist.',
  ],
  'school-management': [
    'Demo seed data uses a known password in development; production seeding requires `DEMO_SEED_PASSWORD` and the seed refuses the demo value when `NODE_ENV=production`.',
    'PostgreSQL RLS migrations exist, but tenant isolation also depends on query scoping that has not been audited per route.',
    'Build, tests and database connection were not executed in this phase.',
  ],
  'luxury-hotel': [
    'The Vite root stays at the application root because `@cloudflare/vite-plugin` resolves the Worker entry from `wrangler.jsonc`; frontend and backend source are separated on disk but share that root.',
    '`deploy.json` points at `dist/luxury-hotel/index.js`, derived from the `wrangler.jsonc` name; this output path has not been verified by a build because dependencies are not installed.',
    'No automated unit tests; only a scripted integration test (`tests/integration.mjs`) that requires a running server and a populated D1 database.',
  ],
  'gym-management': [
    'Authentication is identity-header based in development only; production fails closed and is therefore unusable until a real session/token verifier is implemented.',
    'A second Electron desktop application (`desktop/`) shares the backend and is unaffected by the restructure, but its build was not executed.',
    'Database migrations (001–006) were relocated to `database/migrations`; their application against a live PostgreSQL instance was not executed.',
  ],
  'restaurant-management': [
    'Production authentication is incomplete: there is no production identity provider wired to the session verifier. This application is not production-ready.',
    'Uses pnpm filters per workspace; `pnpm install` was not executed, so build and typecheck results are pending.',
    'The local PostgreSQL bootstrap (`scripts/ensure-db.mjs`, `.postgres/`, `run/`) is development-only; a deployment must supply `ESENZIAT_DATABASE_URL`.',
  ],
  'event-venue-management': [
    '`prisma generate` must run before typechecking or building (postinstall/`db:generate`); a clean checkout without Prisma Client will not typecheck.',
    'Backend tests require a reachable PostgreSQL database; they were not executed in this phase.',
    'Prisma schema and seed moved to `database/prisma`; all Prisma tooling paths were updated and `prisma generate` was verified.',
  ],
  'inventory-management': [
    'Sessions are bearer tokens kept in browser localStorage; a strict CSP and XSS review are required before exposing the app to untrusted content.',
    'Local development can still bypass the login screen on loopback when the API runs outside production and `ALLOW_LOCAL_DEV_SESSION` is not `0`; keep it `0` in shared environments.',
    '`types.ts`, `glass.css`, `EcosystemHub.tsx` and `Dashboard.tsx` are split into focused modules; Dashboard tabs live under `frontend/src/pages/dashboard/`.',
    'No automated browser test covers the login form; the API auth suite covers admin-only routes, role validation, inventory entitlement, deactivation, session revocation, expired-session cleanup, password changes and login throttling against a throwaway SQLite database.',
    'Sales use FEFO batch allocation and reject expired batch stock. Unbatched warehouse stock is represented by an AUTO-* batch when first consumed; legacy returns fall back to that batch when no original allocation exists. Existing databases receive the additive batch tables/indexes through an idempotent startup migration.',
  ],
  'revenue-crm': [
    'Requires Freebuff OIDC to be configured; without it every API request is rejected (fails closed by design).',
    'Cloudflare D1 tests require a Wrangler environment; they were not executed in this phase.',
    'Single-line index files were left as-is; the Worker entry is small and split already by route module.',
  ],
  'workforce-hrm-pm': [
    'Without `DATABASE_URL` the server falls back to a single-writer JSON file store intended for development only.',
    '`backend/src/index.ts` (~1.6k lines) still contains route registration and several handlers; splitting it further requires redesigning the router composition.',
    'Backend tests need a database and were not executed in this phase.',
  ],
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.git', 'dist', 'build', '.wrangler', '.data', 'data', '.postgres', 'run'].includes(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, files)
    else files.push(full)
  }
  return files
}

function envKeys(file) {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => /^\s*([A-Z][A-Z0-9_]*)=/.exec(line))
    .filter(Boolean)
    .map((match) => match[1])
}

function routeFiles(appDir) {
  const roots = [join(appDir, 'backend', 'src', 'routes'), join(appDir, 'backend', 'routes'), join(appDir, 'backend', 'src', 'worker', 'routes'), join(appDir, 'backend', 'src', 'modules')]
  const names = []
  for (const root of roots) {
    if (!existsSync(root)) continue
    for (const file of walk(root)) {
      const name = relative(root, file).split(sep).join('/')
      if (/\.(ts|js)$/.test(name) && !name.includes('.test.')) names.push(name)
    }
  }
  return names.sort()
}

function manifestFacts(appDir) {
  const manifestPath = join(appDir, 'package.json')
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
  const deps = Object.keys({ ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) })
  const shared = deps.filter((name) => name.startsWith('@essenziat/') && existsSync(join(ROOT, 'shared', 'packages', name.slice('@essenziat/'.length))))
  return { manifest, deps, shared }
}

const docs = []

for (const app of registry.applications) {
  const appDir = join(APPS, app.id)
  if (!existsSync(appDir)) continue

  const { manifest, deps, shared } = manifestFacts(appDir)
  const scripts = Object.entries(manifest.scripts ?? {}).map(([name, command]) => `| \`npm run ${name}\` | \`${command}\` |`)
  const routes = routeFiles(appDir)
  const env = envKeys(join(appDir, 'config', 'env.example'))
  const files = walk(appDir)
  const migrations = ['database/migrations', 'database/prisma/migrations', 'database/prisma', 'database/schemas']
    .map((path) => join(appDir, path))
    .filter((dir) => existsSync(dir))
    .map((dir) => `${relative(appDir, dir).split(sep).join('/')}/ (${readdirSync(dir).length} entries)`)

  const body = `# ${app.name}

> Generated from the repository by \`tooling/scripts/generate-app-docs.mjs\`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | \`${app.id}\` |
| Capability namespace | \`${app.namespace}\` |
| Version | ${app.version} |
| Workspace | \`${app.workspace}\` |
| Runtime | ${app.runtime} |
| API base path | ${app.apiBasePath ? `\`${app.apiBasePath}\`` : 'none'} |
| Health path | ${app.healthPath ? `\`${app.healthPath}\`` : 'none'} |
| Authentication | ${app.auth.mode}${app.auth.requiresOrganization ? ' (organization required)' : ''} |
| Database | ${app.database.engine}${app.database.fallbackEngine ? ` (fallback: ${app.database.fallbackEngine})` : ''} |
| Integration status | \`${app.integrationStatus}\` |
| Files / dependencies | ${files.length} files, ${deps.length} declared packages |

## Architecture

${app.notes ?? ''}

- Frontend source: \`frontend/\` — entry \`${findEntry(appDir, 'frontend') ?? 'none (no browser UI)'}\`
- Backend source: \`backend/\` — entry \`${findEntry(appDir, 'backend') ?? 'none'}\`
- Database artefacts: ${migrations.length ? migrations.join(', ') : 'none'}
- Tests: \`tests/\` and colocated \`*.test.*\` files
- Configuration: \`config/env.example\`

## API routes

${routes.length ? routes.map((route) => `- \`${route}\``).join('\n') : 'No route modules were found in the standard locations; see the backend entry point.'}

## Database ownership

Scope \`${app.database.scope}\` on ${app.database.engine}${app.database.binding ? ` (binding \`${app.database.binding}\`)` : ''}.

Owned tables:

${app.database.ownedTables.length ? app.database.ownedTables.map((table) => `- \`${table}\``).join('\n') : '- none'}

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see \`docs/integrations/INTEGRATION_REGISTRY.md\`).

## Environment variables

${env.length ? env.map((key) => `- \`${key}\``).join('\n') : 'No runtime environment variables are required.'}

Copy \`config/env.example\` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

${app.capabilities.length ? app.capabilities.map((capability) => `- \`${capability}\``).join('\n') : '- none'}

Consumed from other applications:

${app.consumes.length ? app.consumes.map((capability) => `- \`${capability}\``).join('\n') : '- none'}

Published events:

${app.publishes.length ? app.publishes.map((event) => `- \`${event}\``).join('\n') : '- none'}

These are declared contracts. No cross-application call is implemented yet, so the registry
reports \`${app.integrationStatus}\`.

## Shared packages used

${shared.length ? shared.map((name) => `- \`${name}\``).join('\n') : 'None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.'}

## Commands

| Command | Effect |
| --- | --- |
${scripts.join('\n')}

## Known limitations

${(LIMITATIONS[app.id] ?? ['No additional limitations recorded.']).map((item) => `- ${item}`).join('\n')}

## Status

- Frontend: ${statusFor(appDir, 'frontend')}
- Backend: ${statusFor(appDir, 'backend')}
- Database: ${app.database.engine === 'none' ? 'no persistence by design' : `schema/migrations present (${app.database.engine}); connection not exercised in this phase`}
- Authentication: ${authStatus(app)}
- Integration: declared only (\`${app.integrationStatus}\`)
- Export: ready — \`node tooling/project-export/export.mjs --app ${app.id}\`
`

  const target = join(appDir, 'docs', 'README.md')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, body)
  docs.push(app.id)
}

function findEntry(appDir, layer) {
  const candidates = layer === 'frontend'
    ? ['frontend/src/main.tsx', 'frontend/src/main.jsx', 'frontend/src/main.js', 'frontend/index.html']
    : ['backend/src/index.ts', 'backend/src/index.js', 'backend/src/worker/index.ts', 'backend/index.js', 'backend/index.ts', 'backend/src/server.ts']
  return candidates.find((path) => existsSync(join(appDir, path))) ?? null
}

function statusFor(appDir, layer) {
  const dir = join(appDir, layer)
  if (!existsSync(dir)) return 'not present (this application has no such layer)'
  return 'source organised; build not executed in this phase'
}

function authStatus(app) {
  if (app.auth.mode === 'none-public-forms') return 'public endpoints only; no accounts'
  if (app.auth.mode === 'none-storefront') return 'none (static storefront)'
  if (app.integrationStatus === 'local-only' && ['gym-management', 'restaurant-management'].includes(app.id)) {
    return `${app.auth.mode} — production verifier incomplete (see docs/security/SECURITY_AUDIT.md)`
  }
  if (app.id === 'inventory-management') {
    return `${app.auth.mode} — browser login, session restore, logout, role-based admin controls and operator entitlement implemented; API contract verified against a throwaway database`
  }
  return `${app.auth.mode} — implemented, verified statically only`
}

console.log(`generated documentation for ${docs.length} applications: ${docs.join(', ')}`)
