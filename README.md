# ESSENZIAT DIGITAL — Engineering Ecosystem

Eleven independently developed applications, restructured into one engineering ecosystem:
shared source lives in `shared/` and `platform/`, every application keeps its own identity,
business logic, database and release cycle, and integration happens through an explicit,
configuration-driven registry rather than import paths.

This repository is **not** a product and contains no unified user-facing workspace. Each
application remains its own system. What is shared is engineering: types, contracts,
authentication interfaces, logging, validation, database utilities, the integration
registry and the tooling that validates all of it.

## The applications

The list below is a reading aid, not the source of truth. Product identity, category, lifecycle
and public visibility live in `applications/<product>/essenziat.product.json`; the registry,
public catalogue and showcase data are generated from those manifests. The ecosystem is
designed to grow without editing this table, the website or any fixed count.

| # | Application | Directory | Runtime | Database |
| --- | --- | --- | --- | --- |
| 1 | Branchwork Team Management | `applications/team-management` | Cloudflare Worker | none |
| 2 | ESSENZIAT Construction & Infrastructure OS | `applications/infrastructure-os` | Node (Express) | PGlite / PostgreSQL-compatible |
| 3 | PRORETAIL Shopping Web | `applications/shopping-web` | static Vite SPA | none |
| 4 | ESSENZIAT School OS | `applications/school-management` | Node (Express) | PostgreSQL (PGlite fallback) |
| 5 | Aurelle Luxury Hotel Management | `applications/luxury-hotel` | Cloudflare Worker | Cloudflare D1 |
| 6 | ESSENZIAT GYM OS | `applications/gym-management` | Node (Express) + Electron desktop | PostgreSQL (PGlite fallback) |
| 7 | ESSENZIAT Restaurant OS | `applications/restaurant-management` | Node (Express) | PostgreSQL |
| 8 | ESSENZIAT Event & Venue Management OS | `applications/event-venue-management` | Node (Express) | PostgreSQL (Prisma) |
| 9 | ESSENZIAT Retail & Inventory OS | `applications/inventory-management` | Node (http) | SQLite (`node:sqlite`) |
| 10 | ESSENZIAT Revenue OS / CRM | `applications/revenue-crm` | Cloudflare Worker | Cloudflare D1 |
| 11 | ESSENZIAT Workforce OS (HRM + PM) | `applications/workforce-hrm-pm` | Node (Express) | PostgreSQL / JSON file |

Each application directory contains its own `docs/README.md` describing entry points, API
routes, database ownership, environment variables, build and test commands, and its known
limitations.

## Directory architecture

```
.
├── applications/                 # the eleven products, each independent
│   └── <app>/
│       ├── frontend/             # browser source (React/Vite) where the app has a UI
│       ├── backend/              # server or worker source
│       ├── database/             # migrations / schemas owned by this app
│       ├── public/               # static assets served as-is
│       ├── tests/                # test sources (unit / integration / e2e)
│       ├── config/env.example    # documented environment variables (no values)
│       ├── docs/README.md        # application documentation
│       └── package.json          # build entry points and dependencies
│
├── shared/
│   ├── packages/                 # 14 reusable libraries, consumed as file: dependencies
│   └── ui/                       # design tokens + accessibility foundations
│
├── platform/                     # cross-application runtime services
│   ├── integration/              # the application registry (single source of truth)
│   ├── identity/                 # service identity and signed service tokens
│   ├── security/                 # same-origin checks, CSRF, header sanitisation
│   ├── api-gateway/              # registry-driven routing and health aggregation
│   ├── event-system/             # outbox + in-process event bus + relay
│   └── configuration/            # environment loading for platform services
│
├── infrastructure/               # engine inventory, deployment targets, env policy
├── tooling/                      # inventory, validation, build, export scripts
└── docs/                         # architecture, database, integration and security docs
```

Build configuration (`vite.config.ts`, `tsconfig.json`, `wrangler.jsonc`) stays at each
application root because the frameworks require it there; `config/` holds environment
templates. Applications with a genuine internal library keep it under their own
`packages/` (restaurant) or `shared/` (CRM, hotel, school, gym, workforce, team) directory.

## Shared packages

Source-first TypeScript packages (`main` points at `src/index.ts`), consumed through local
`file:` dependencies — no npm workspaces at the root, no eleven copies of `node_modules`.

| Package | Purpose |
| --- | --- |
| `@essenziat/types` | Branded identifiers, entity base types, JSON types |
| `@essenziat/contracts` | Envelope, pagination, error and event contracts |
| `@essenziat/validation` | Zod primitives: email, phone, slug, money, pagination |
| `@essenziat/api-client` | Typed fetch client with timeout, CSRF hook, envelope handling |
| `@essenziat/authentication` | Session tokens, hashing, bearer/cookie extraction, principal type |
| `@essenziat/authorization` | Principal/role checks and Express-style middleware |
| `@essenziat/organization` | Organization context and membership resolution |
| `@essenziat/permissions` | Permission algebra (`resource.action`, wildcards) |
| `@essenziat/audit` | Audit event shape and recorder interface |
| `@essenziat/notifications` | Notification channel interface and dispatcher |
| `@essenziat/file-management` | Storage interface, key generation, validation |
| `@essenziat/database-utils` | Transaction helper, pagination, retry, identifier safety |
| `@essenziat/logging` | Structured logger with redaction |
| `@essenziat/common-utilities` | Dates, money, strings, result type |

`shared/ui` intentionally contains only design tokens and CSS foundations. The
applications use React 18 and React 19 with Tailwind 3 and Tailwind 4; shipping shared
React components would force an upgrade on working products, so components stay
application-specific. The reasoning is recorded in `docs/decisions/ARCHITECTURE_DECISIONS.md`.

## Database architecture

Applications keep their own databases. There is no shared database and no cross-database
writes; the full ownership map is in `docs/database/DATABASE_OWNERSHIP.md` and machine
readable in `platform/integration/registry.json` (`database.scope`, `database.ownedTables`).

- PostgreSQL: school, gym, restaurant, event, workforce
- PGlite (PostgreSQL-compatible, local): infrastructure
- Cloudflare D1: hotel, CRM
- SQLite (`node:sqlite`): inventory
- No persistence: team, shopping

Each application's migrations remain where its tooling expects them, and every runtime
database present in the tree was preserved. Nothing was reset or migrated as part of this
restructuring.

## Integration architecture

`platform/integration/registry.json` is the single description of who provides what:

- application id, namespace, name, version, workspace
- API base path, health path, runtime kind
- authentication mode and organization requirement
- database engine, scope and owned tables
- capabilities, consumed capabilities, published events, integration status

`platform/integration/src/registry.ts` validates it (structure, unique ids/namespaces,
per-scope table ownership, provider resolution, cycle detection). The API gateway routes by
registry entry rather than hardcoded URLs, and platform service-to-service calls carry an
HMAC-signed service token.

No application claims an integration it does not have: every entry currently reports
`local-only` or `partial`, and the notes explain exactly what is missing. See
`docs/integrations/INTEGRATION_REGISTRY.md`.

## Dependency management

- Root: no workspace orchestration, no root `node_modules`, no shared dependency mega-package.
- Applications: keep their own lockfile and their exact versions; React 18/19, Tailwind 3/4,
  Prisma/Kysely/raw SQL and the various database drivers stay app-specific.
- Shared packages: `file:` references, so an application resolves them locally after
  `npm install` and an export bundle resolves them without root paths.
- `node tooling/dependency-management/analyze-dependencies.mjs` reports cross-application
  version drift (30 shared packages currently differ in minor versions between applications)
  and verified-unused declarations.

## Security principles

1. No hardcoded production password, API secret or signing key.
2. No silent administrator fallback: unauthenticated requests get `401`.
3. No unauthenticated destructive endpoints.
4. Client-supplied identity or tenant headers are never trusted without a verified session.
5. Passwords use `scrypt`/`bcrypt`; session tokens are random, stored hashed, and expire.
6. Authorization is enforced server-side, per route, from the verified principal.
7. Development authentication is separate from production and cannot activate in
   production (loopback-only fallbacks are gated on an explicit flag).

The completed fixes, the remaining gaps and their exact locations are in
`docs/security/SECURITY_AUDIT.md`. Applications whose production authentication is still
incomplete are labelled as such — none of them is production-ready yet.

## Development setup

Prerequisites: Node 22+ (Node 24 used here), the package manager each application's
lockfile names (`package-lock.json` for most, `bun.lock` for hotel and team, `pnpm` for
restaurant), and PostgreSQL only for the applications that need it.

```bash
# 1. Validate the ecosystem (no application dependencies required)
cd tooling
npm install                 # tooling dependencies only (typescript, tsx, zod)
npm run validate            # imports, manifests, registry, environment, shared typecheck

# 2. Work on one application
cd ../applications/inventory-management
npm install
cp config/env.example .env  # then fill in your own values
npm run dev
```

Tooling commands (all work in PowerShell and bash):

| Command | Purpose |
| --- | --- |
| `npm run inventory` | File/LOC/entry-point inventory per application (`tooling/inventory.json`) |
| `npm run validate` | All five validation steps |
| `npm run validate:imports` | Every relative/aliased/shared import resolves to a real file |
| `npm run validate:manifests` | Manifests, tsconfigs, JSONC, workspaces, `file:` targets |
| `npm run validate:registry` | Registry schema, namespaces, table ownership, cycles |
| `npm run typecheck:shared` | TypeScript check of `shared/` and `platform/` |
| `npm run analyze:deps` | Dependency inventory, drift and unused declarations |
| `node build/build-apps.mjs` | Run each application's build/typecheck, reporting skipped installs honestly |
| `node scripts/run-tests.mjs` | Run each application's test script |
| `node scripts/inventory.mjs` | Ecosystem inventory |
| `node validation/validate-databases.mjs` | Engine declarations vs migrations and runtime databases |
| `node validation/validate-integrations.mjs` | Consumed capabilities vs declared providers |
| `node validation/validate-env.mjs` | Secret files and undocumented environment variables |
| `node project-export/export.mjs --list` | Which shared packages each application would export |
| `node project-export/export.mjs --app <id>` | Assemble a standalone source bundle (no archive) |
| `npm run sync:status` | Connection status: transport, last sync, pending changes, conflicts |
| `npm run sync` / `npm run sync:apply` | Observe / publish changes continuously |
| `npm run sync:once` | One publish cycle (script- and pre-shutdown-friendly) |
| `npm run sync:test` | End-to-end connection test on throwaway repositories |

## Connected local environment

This folder is the authoritative source. Freebuff Desktop works directly on these files — no
archive upload, no project replacement, no second development root. The page / Cloud project
entry is reached through the project's git remote, which is the only continuous channel the
platform supports; a Cloud copy never writes back on its own.

`tooling/sync/agent.mjs` is the local half: it watches the tree, keeps a restart-safe journal in
`.sync/`, commits change batches, pulls with rebase, and refuses to overwrite either side when
the same file changed twice. `sync/projects.json` is the permanent identity map for the eleven
applications and the shared layers, and a `shared/` edit is reported against every application
that declares the affected package.

```bash
node tooling/sync/agent.mjs status          # connection, pending changes, conflicts
node tooling/sync/agent.mjs start --apply   # continuous local → remote publishing
node tooling/sync/agent.mjs once --apply    # a single cycle
node tooling/sync/agent.mjs resolve         # conflict resolution steps
```

Secrets, dependencies, build output and live databases are never synchronised; the full policy,
the verified platform limits and the test results are in
`docs/sync/CONNECTED_ENVIRONMENT.md`. `gym-management` and `school-management` keep their own
pre-existing repositories and are deliberately excluded from the workspace history.

## Project export

`tooling/project-export/export.mjs` copies one application plus the exact shared packages
it imports (transitively), rewrites `file:` references to the bundle layout, strips build
output, runtime caches, secrets and runtime databases, and writes `INSTALL.md` and
`EXPORT-MANIFEST.json`. The result is a directory that can be zipped and extracted anywhere
without the other products. No archives are produced in this phase.

## Where to read more

- `docs/architecture/UNIFIED_ARCHITECTURE.md` — layers, boundaries, request/data flow
- `docs/architecture/PROJECT_DEPENDENCY_MAP.md` — who depends on what
- `docs/database/DATABASE_OWNERSHIP.md` — table and data ownership
- `docs/integrations/INTEGRATION_REGISTRY.md` — capabilities and real integration status
- `docs/security/SECURITY_AUDIT.md` — fixes applied, gaps remaining
- `docs/decisions/ARCHITECTURE_DECISIONS.md` — why the structure is what it is

Phase 01 (architecture, readiness, security baseline, registry, CI/CD, website plan):

- `docs/phase-01/ECOSYSTEM-ARCHITECTURE.md` — the five dimensions and what is actually implemented
- `docs/phase-01/APPLICATION-READINESS-MATRIX.md` — per-product verification evidence
- `docs/phase-01/SECURITY-BASELINE.md` — findings, severity, rotation guidance
- `docs/phase-01/REPOSITORY-OWNERSHIP.md` — repositories, branches, recovery, the two nested repos
- `docs/phase-01/PRODUCT-REGISTRY-SPECIFICATION.md` — manifest schema and discovery rules
- `docs/phase-01/PLATFORM-CORE-ROADMAP.md`, `docs/phase-01/INTEGRATION-ROADMAP.md`
- `docs/phase-01/CI-CD-ARCHITECTURE.md` — what runs today and what a deployment would require
- `docs/phase-01/WEBSITE-ARCHITECTURE.md`, `docs/phase-01/WEBSITE-DESIGN-DIRECTION.md`
- `docs/phase-01/ENGINEERING-DECISIONS.md` — ADR-015 … ADR-020
- `docs/phase-01/PHASE-01-EXECUTION-REPORT.md` — the full report
