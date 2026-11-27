# Application readiness matrix

Verified on 2026-11-27/28 on Windows 11, Node v24.16.0, npm 11.13.0. Every result below comes
from a command executed in this phase; nothing is inferred from earlier reports.

Legend: **verified** = executed and passed · **failed** = executed and failed · **partial** =
executed with a recorded limitation · **not verified** = not executed (reason given) ·
**n/a** = the product declares no such step.

Dimensions are independent. A product is never "Production Ready" because its build passed.

## Summary

| Product | Architecture | Install | Build | Typecheck | Tests | Runtime | Integration | Security | Staging | Production |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| team-management | verified | verified | **verified** | **verified** | n/a | not verified | local-only | partial | — | — |
| infrastructure-os | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |
| shopping-web | verified | verified | **verified** | n/a | n/a | not verified | none | verified | — | — |
| school-management | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |
| luxury-hotel | verified | verified | **verified** | **verified** | not verified | not verified | local-only | partial | — | — |
| gym-management | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |
| restaurant-management | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |
| event-venue-management | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |
| inventory-management | verified | verified | **verified** | **verified** (in build) | **verified** | not verified | partial | partial | — | — |
| revenue-crm | verified | verified | **verified** | not declared | not verified | not verified | local-only | partial | — | — |
| workforce-hrm-pm | verified | not verified | not verified | not verified | not verified | not verified | local-only | partial | — | — |

No product is Staging Ready or Production Ready: no staging or production environment exists,
and no deployment was performed or authorised.

## Evidence per product

### team-management — Build Verified, Typecheck Verified

```
npm install --no-package-lock        → 135 packages (4m)
npm run build                        → vite 8.4.0, 494.59 kB / 158.55 kB gzip, postbuild OK (exit 0)
npm run typecheck                    → tsc --noEmit (exit 0)
tooling/ci/pipeline.mjs --app team-management → PASSED
```

Bug found and fixed: `scripts/postbuild.mjs` cleaned `new URL('../dist', import.meta.url).pathname`,
which on Windows produced `C:\C:\Users\...\my%20all%20projects\applications\team-management\dist`
and crashed the build after Vite had succeeded. It now uses `fileURLToPath`; a second build
passes and `dist` contains no `.map` or hidden files, which is what the Sites uploader requires.

Remaining: `dev` binds `0.0.0.0` (should be `127.0.0.1` for local preview on Windows), no test
script, no runtime start performed.

### shopping-web — Build Verified

```
npm install --no-package-lock        → 158 packages (2m)
npm run build                        → vite 8.4.0, 2,717 modules, 420.71 kB / 122.28 kB gzip (exit 0)
```

No typecheck or test script is declared, so neither is claimed. No backend: the storefront has
no server-side cart or order flow.

### inventory-management — Build Verified, Tests Verified

```
npm install --no-package-lock        → 211 packages (51s)
npm run build                        → tsc --noEmit && vite build (exit 0, 14.99s)
npm test                             → 9 API suites + chart contract tests passed (exit 0)
```

Two defects found and fixed:

1. `backend/db.js` ignored the documented `NEXUS_DB_PATH` binding and always opened
   `data/nexus.db`. It now resolves the env var and falls back to `data/nexus.db`.
2. `tests/api.test.js` depended on pre-existing category/supplier/company/warehouse rows, so it
   could only run against the populated live database — while inserting and deleting rows there.
   Added hermetic fixtures and `tests/run-api-tests.mjs`, which points the suite at a temporary
   database. Verified: `npm test` passes and `data/nexus.db` mtime is unchanged (04:41:55).

Remaining: the frontend has no login screen, so the authenticated API cannot be exercised from
the UI; no runtime start performed.

### luxury-hotel — Build Verified, Typecheck Verified

```
npm install --no-package-lock        → 135 packages (2m)
npm run build                        → Worker bundle 289.06 kB + client 2,747 modules (exit 0)
npm run typecheck                    → tsc --noEmit (exit 0)
```

Recorded limitation: the client entry chunk is 755.76 kB (221.45 kB gzip) and Vite warns it
exceeds 500 kB. Performance work is required before a public launch; not treated as a build
failure.

Not run: `test:integration` (starts D1/Miniflare semantics), no runtime start.

### revenue-crm — Build Verified

```
npm install --no-package-lock        → 163 packages (8m)
npm run build                        → vite 8.4.0 + postbuild check (exit 0)
```

Recorded limitation: `index` chunk 531.11 kB (163.75 kB gzip), above the 500 kB warning.

Authentication depends on Freebuff OIDC configuration; without it the API rejects every request
(fails closed). No typecheck script is declared.

### infrastructure-os — Not Verified

Source and architecture inspected statically; imports, manifest and environment validation pass
in the ecosystem suite. Not executed: dependency install and build were not run in this phase
(resource budget), so no build claim is made. PGlite data must not be reset; tests were not run
for that reason.

### school-management — Not Verified, source unbacked

Static validation only. Two blockers: (1) the current source is not committed anywhere — the
nested repository still holds the pre-restructure initial commit (SEC-02); (2) dependencies and
build were not executed. Tenant-scoped RLS migrations exist but were not applied or tested.

### gym-management — Not Verified, source unbacked

Static validation only, same backup blocker as school-management. Additionally, production
identity verification is not implemented; the API fails closed outside development. Electron
desktop build was not attempted.

### restaurant-management — Not Verified

Static validation only. Bundles a local PostgreSQL server (`.postgres/`, excluded from releases),
which is why its install/build was not run: starting it risks touching development data. No
production authentication provider is wired.

### event-venue-management — Not Verified

Static validation only. npm workspaces (frontend/backend) with Prisma; `prisma generate` and the
database schema were not exercised. Eight environment variables used in code are undocumented —
a documentation gap recorded by `validate-env.mjs`.

### workforce-hrm-pm — Not Verified

Static validation only. PostgreSQL or JSON-file fallback; the JSON store is single-writer and
development-only. No install, build or test executed.

## Cross-product verification (executed)

| Check | Result |
| --- | --- |
| `tooling/validation/validate-all.mjs` | **6/6 steps passed** (imports, manifests, registry, products, environment, shared typecheck) |
| `platform/products/build.mjs --check` | 11 products registered, artefacts current |
| `tooling/ci/pipeline.mjs --app shopping-web --app team-management` | 2 passed, release record written |
| Product registry discovery | 11/11 manifests valid; graph acyclic; no duplicate ids/slugs |
| `npm test` isolation (inventory) | live `data/nexus.db` mtime unchanged |

## What is still required for Production Ready

1. A hosted environment with a release record per deployment (none exists).
2. An identity provider for gym, restaurant and every product that must authenticate users.
3. Runtime health checks and an executed critical-workflow test per product.
4. Tenant-isolation review with RLS for multi-tenant PostgreSQL products.
5. Bundle-size work for luxury-hotel and revenue-crm before public launch.
6. Backups and a restore drill for every database.
