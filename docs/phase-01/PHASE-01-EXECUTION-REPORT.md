# Phase 01 — Master architecture, security baseline, application readiness

Executed on the real local source tree (`my all projects/`) on 2026-11-27/28.
Node v24.16.0, npm 11.13.0, Windows 11, Git Bash.

Everything below is either an executed result or is explicitly labelled as designed or
unverified. No phase completion is claimed on the basis of documentation alone.

---

## 1. Executive summary

The ecosystem already had eleven applications, a shared library layer, a platform contract layer,
validation tooling and a working git sync agent. It did not have a machine-readable product
identity: the showcase hardcoded eleven products in an array and the string "11" in five places,
so the "dynamic ecosystem" requirement was unmet regardless of how good the applications were.

This phase delivered four things that change the architecture rather than describe it:

1. **A dynamic product registry.** Eleven manifests, a versioned schema, a dependency-free
   validator/discovery builder, three generated projections, and a CI check that fails when they
   drift. Adding a product no longer touches any website code.
2. **A registry-driven showcase.** The hardcoded array and every fixed count are gone; cards,
   filters and product detail are generated from validated metadata, with no build step.
3. **Real verification.** Five products were installed and built; two typechecked; one test suite
   was made hermetic and executed. Three genuine cross-platform/logic defects were found and
   fixed in the process (Windows path bug, registry step path bug, test database isolation).
4. **A security and ownership baseline with evidence.** No secret was found in history or in the
   tree, but the repository is **public** while containing proprietary source, and two products
   have **no current backup**. Both are reported, neither was changed without authorisation.

The eleven applications still build and own their data independently. No database was reset,
migrated or overwritten; the one database touched by a test was a temporary copy, proven by an
unchanged `mtime` on the live file.

## 2. Architecture discovered

| Layer | Reality |
| --- | --- |
| Products | 11 applications in `applications/`; 9 in the workspace repository, 2 in their own nested repositories |
| Shared | 14 source-first TypeScript packages + `shared/ui` design tokens, consumed via `file:` |
| Platform | 6 modules with real implementations (integration, identity, security, gateway, events, configuration) and **zero runtime consumers** |
| Tooling | imports/manifests/registry/env validation, shared typecheck, dependency analysis, sync agent with 14-step E2E, export |
| Infrastructure | engine and deployment target records only; no provisioned environment |
| Data | PostgreSQL/PGlite (5), Prisma/Kysely PostgreSQL (2), D1 (2), SQLite (1), none (2) |

The platform is a contract layer, not a running service. Every product's integration status is
`local-only` except inventory (`partial`), which logs events locally. Nothing calls anything.

## 3. Repository ownership and security findings

**Repositories.** Workspace `SALIKAMIR/my-all-projects` (1,212 tracked files, branch `main`,
clean at start), plus nested `SALIKAMIR/GYM-management-` and `SALIKAMIR/school-management-`.

| ID | Severity | Finding |
| --- | --- | --- |
| SEC-01 | **Critical** | The repository is publicly readable (unauthenticated GitHub API → `200`) and contains proprietary source for nine products. Not changed: visibility is an owner decision. |
| SEC-02 | **High** | Both nested repositories hold only the pre-restructure "Initial commit"; current source is uncommitted and gitignored by the workspace, so two products have no backup. |
| SEC-03 | Medium | The sync task's last result was `-1073741510` and the agent was not running, while `git status` looked clean. |
| SEC-04 | Medium | Production authentication is incomplete for restaurant-management and gym-management (both fail closed). |
| SEC-05 | Low | The internal registry contains paths and commands; the website must consume the sanitised catalogue. |

**Secrets.** Zero tracked `.env` files, zero tracked keys/certificates, zero commits ever adding
an `.env`, zero private-key/Stripe-live/AWS-key patterns in history. No rotation is required by
evidence; guidance is in `SECURITY-BASELINE.md` §5.

## 4. Critical fixes implemented

| # | Fix | File | Why it mattered |
| --- | --- | --- | --- |
| 1 | Windows build crash in postbuild cleanup (`C:\C:\…\my%20all%20projects`) | `applications/team-management/scripts/postbuild.mjs` | `npm run build` failed after a successful Vite build; the app could not produce a deployable `dist` on Windows |
| 2 | Registry validation step resolved to `tooling/platform/…` | `tooling/validation/validate-all.mjs` | The new mandatory check silently failed inside the suite while passing standalone |
| 3 | CI `.cmd` spawn produced empty failures | `tooling/ci/pipeline.mjs` | Release records showed `exitCode: null` with no output; now runs npm's JS entry through Node and records spawn errors |
| 4 | `NEXUS_DB_PATH` documented but ignored | `applications/inventory-management/backend/db.js` | Deployment binding did nothing; tests necessarily hit live data |
| 5 | Test suite required live seed rows and mutated live data | `tests/api.test.js` + new `tests/run-api-tests.mjs` | Tests now run hermetically against a temp DB; live `data/nexus.db` untouched |
| 6 | Hardcoded product list and fixed counts on the public page | `showcase/index.html` | Direct violation of the dynamic-ecosystem requirement |
| 7 | Repeated `--app` flags ignored in CI | `tooling/ci/pipeline.mjs` | Selecting two products silently ran one |

## 5. Application-by-application readiness

Full evidence in `APPLICATION-READINESS-MATRIX.md`.

| Product | Build | Typecheck | Tests | Runtime | Verdict |
| --- | --- | --- | --- | --- | --- |
| team-management | ✅ | ✅ | n/a | not started | Build verified |
| shopping-web | ✅ | n/a | n/a | not started | Build verified |
| inventory-management | ✅ | ✅ | ✅ 9 suites | not started | Build + tests verified |
| luxury-hotel | ✅ | ✅ | not run | not started | Build verified; 755 kB chunk warning |
| revenue-crm | ✅ | not declared | not run | not started | Build verified; 531 kB chunk warning |
| infrastructure-os | ✅ | ✅ | ✅ 131 tests | not started | Build + tests verified; 3.59 MB chunk |
| workforce-hrm-pm | ✅ | ✅ | ✅ 12 tests | not started | Build + tests verified |
| event-venue-management | ✅ | ✅ | ✅ 20 tests | not started | Verified against isolated PostgreSQL 18 |
| restaurant-management | ✅ | ✅ | partial (13 API pass; empty frontend suite) | not started | Build verified |
| school-management | ✅ | ✅ | ✅ 28 tests | not started | Build + tests verified; source still unbacked |
| gym-management | ✅ | ✅ | failed — no test files | not started | Build verified; no tests exist; source still unbacked |

No product is Staging or Production Ready. No `available` lifecycle state was assigned.

## 6. Actual builds, tests and runtime verification

Executed:

- `npm install` + `npm run build` for shopping-web, team-management (twice), inventory-management,
  luxury-hotel, revenue-crm.
- `npm run typecheck` for team-management and luxury-hotel.
- `npm test` for inventory-management: 9 API suites plus 6 chart-contract assertions.
- `tooling/validation/validate-all.mjs`: **6/6**.
- `platform/products/build.mjs --check`: 11 products, artefacts current.
- `tooling/ci/pipeline.mjs --app shopping-web --app team-management`: 2 passed, release record
  `run/releases/rel-20261127214344-871154.json`.

Not executed, with reasons:

- Runtime startup and health checks for any product (would start long-lived servers and, for
  PostgreSQL products, a database; out of scope for a verification-only pass).
- Six products' installs/builds were **subsequently executed** on request; results are in
  `APPLICATION-READINESS-MATRIX.md`. Nine products install, typecheck and build; seven have
  executed tests. Runtime startup and health checks remain unexecuted for every product.
- `luxury-hotel` integration test (Miniflare/D1 semantics) — not run.
- Any authentication flow end to end — therefore no security claim is made beyond static review.
- The GitHub Actions workflow — committed, never executed on GitHub.

## 7. Remaining blockers

1. **Repository is public** (needs owner action).
2. **Two products unbacked** (needs owner authorisation to commit/push their nested repos).
3. Sync agent supervision: no heartbeat or alert, process can stop unnoticed.
4. No identity provider for gym/restaurant; their APIs fail closed in production.
5. No staging/production environment, deployment record, health monitoring or rollback drill.
6. Tenant isolation is query-level except school; RLS review outstanding.
7. Bundle sizes above the 500 kB warning for two products.
8. No dependency vulnerability scanning in CI.
9. No LICENSE file in a public repository.
10. Two products have no tests at all: gym-management declares vitest with zero test files, and
    restaurant-management's frontend declares vitest with zero test files.
11. Bundle-size work is required for infrastructure-os (3.59 MB), luxury-hotel (756 kB),
    revenue-crm (531 kB) and school-management (527 kB) before a public launch.

## 8. Shared platform assessment

Real implementations, no consumers: `integration` (registry, capability resolution, service
client), `identity` (HMAC service tokens), `security` (origin, CSRF, headers), `api-gateway`
(registry-driven routing, health aggregation), `event-system` (outbox, bus, retry, relay),
`configuration` (zod env). The new `platform/products` is the first platform module with real
consumers (tooling, CI, showcase).

Deliberate non-extraction: UI components, query layers, auth implementations, domain models —
they differ in ways that centralisation would damage. Rationale in `PLATFORM-CORE-ROADMAP.md` §2.

## 9. Dynamic product registry — implemented

- `applications/<product>/essenziat.product.json` × 11 (identity migrated from the existing
  integration registry; no product lost or renamed).
- `platform/products/schema/product-manifest.schema.json` (versioned, draft 2020-12).
- `platform/products/build.mjs` — discovery, 13 validation rules, derivation of runtime,
  database, capabilities, commands, entry points and **observed** dependencies from imports.
- Generated and checked in: `platform/products/registry.json`,
  `platform/products/public-catalog.json`, `showcase/products.js`.
- Public visibility is an explicit boolean, independent of discovery; `--check` fails on staleness
  and on any application directory without a manifest.

Adding a product requires no website, card, filter or count change.

## 10. Website architecture and design direction

Designed, not built (per instruction). `WEBSITE-ARCHITECTURE.md` defines the information
architecture, route generation from `slug`, the sanitised data contract, SEO/OG/sitemap/JSON-LD,
performance budgets, accessibility requirements, the enquiry endpoint with spam protection and a
privacy-first analytics model. `WEBSITE-DESIGN-DIRECTION.md` defines the "engineering dossier"
direction, tokens, type scale, layout rules, motion limits, product presentation and explicit
prohibitions (no fixed product counts, no invented customers or statistics).

What exists today is the developer showcase: single file, registry-driven, scroll-revealed cards,
category filters generated from data, product detail with preview restricted to loopback URLs,
keyboard and reduced-motion support.

## 11. CI/CD architecture and current implementation

Implemented: six-step ecosystem validation, registry staleness check, local release pipeline with
durable release records (commit SHA, dirty flag, per-step status/duration/output tail, database
scripts excluded), and a GitHub Actions workflow (ecosystem + nine-product matrix) that has never
run on GitHub.

Designed only: preview/staging/production environments, deployment records, health monitoring,
rollback. The pipeline never deploys; a passing build is not a release.

## 12. Files created, modified, removed

**Created**

- `platform/products/build.mjs`, `platform/products/schema/product-manifest.schema.json`,
  `platform/products/registry.json`, `platform/products/public-catalog.json`
- eleven `applications/*/essenziat.product.json`
- `showcase/products.js`
- `tooling/ci/pipeline.mjs`, `.github/workflows/ci.yml`
- `applications/inventory-management/tests/run-api-tests.mjs`
- `docs/phase-01/` — ECOSYSTEM-ARCHITECTURE, APPLICATION-READINESS-MATRIX, SECURITY-BASELINE,
  REPOSITORY-OWNERSHIP, PRODUCT-REGISTRY-SPECIFICATION, PLATFORM-CORE-ROADMAP,
  INTEGRATION-ROADMAP, CI-CD-ARCHITECTURE, WEBSITE-ARCHITECTURE, WEBSITE-DESIGN-DIRECTION,
  ENGINEERING-DECISIONS, PHASE-01-EXECUTION-REPORT

**Modified**

- `showcase/index.html` — rewritten data-driven, no fixed counts
- `tooling/validation/validate-all.mjs` — products step
- `tooling/package.json` — registry/CI scripts
- `applications/team-management/scripts/postbuild.mjs`
- `applications/inventory-management/backend/db.js`, `package.json`, `tests/api.test.js`
- `README.md` — dynamic-registry note, phase-01 documentation index
- `platform/integration/registry.json` — not modified (remains the contract source)

**Removed:** nothing. No file, database, migration or history was deleted.

## 13. Database and data preservation

- No database was created, reset, migrated or seeded outside a temporary test file.
- `inventory-management/data/nexus.db` mtime verified unchanged after `npm test`.
- Test databases were created under the OS temp directory and removed.
- `.data/pglite`, `run/pgdata`, D1 directories and SQLite files were not opened by any command
  in this phase.
- The two nested product repositories were neither committed nor pushed, so their (unbacked)
  working state is exactly as found — and still at risk.

## 14. Resource consumption and dependency impact

- Installed dependencies for five products plus tooling; each install is local to its product,
  nothing global.
- Largest observed install: revenue-crm, 163 packages / ~8 minutes; team-management 4 minutes
  (Windows file-system bound).
- `npm install` was run with `--no-package-lock` for products without a lockfile so no new
  lockfile was invented; products with `package-lock.json` use `npm ci` in CI.
- No database server, container or cloud resource was started. Total added source is small: ~9
  tooling/registry files and 12 documents; no runtime dependency was added to any product.

## 15. Recommended next engineering phase

**Phase 02 — make the platform real and close the two critical gaps.**

1. Restrict repository visibility and commit/push the two nested repositories (owner actions).
2. Add sync heartbeat + staleness alert so silence cannot look like success.
3. Stand up the token issuer and prove one `live` integration (event-venue → inventory).
4. Complete install/build/test verification for the six unverified products, sequentially, with
   isolated databases.
5. Implement the website against `public-catalog.json` (Astro static) with real content only.
6. Add dependency/secret scanning and a deployment record format before any staging environment.

The architectural foundation for a growing product ecosystem now exists and is enforced by CI.
What remains is integration, deployment and operational discipline — not restructuring.
