# Application readiness matrix

Verified on 2026-11-27/28 on Windows 11, Node v24.16.0, npm 11.13.0, pnpm 10.34.9 (restaurant
pins `packageManager: pnpm@10.12.1`). Every result below comes from a command executed against
this repository; nothing is inferred from earlier reports or from an application's own docs.

Legend: **verified** = executed and passed · **failed** = executed and failed · **partial** =
executed with a recorded limitation · **not verified** = not executed (reason given) ·
**n/a** = the product declares no such step.

Dimensions are independent. A product is never "Production Ready" because its build passed.

## Summary

| Product | Architecture | Install | Build | Typecheck | Tests | Runtime | Integration | Security | Staging | Production |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| team-management | verified | verified | **verified** | **verified** | n/a | not verified | local-only | partial | — | — |
| infrastructure-os | verified | **verified** | **verified** | **verified** | **verified** (131) | not verified | local-only | partial | — | — |
| shopping-web | verified | verified | **verified** | n/a | n/a | not verified | none | verified | — | — |
| school-management | verified | **verified** | **verified** | **verified** | **verified** (28) | not verified | local-only | partial | — | — |
| luxury-hotel | verified | verified | **verified** | **verified** | not verified | not verified | local-only | partial | — | — |
| gym-management | verified | **verified** | **verified** | **verified** | **failed — no test files** | not verified | local-only | partial | — | — |
| restaurant-management | verified | **verified** | **verified** | **verified** | **partial** (API 13 pass; root script fails on empty frontend suite) | not verified | local-only | partial | — | — |
| event-venue-management | verified | **verified** | **verified** | **verified** | **verified** (20) | not verified | local-only | partial | — | — |
| inventory-management | verified | verified | **verified** | **verified** (in build) | **verified** (9 suites) | not verified | partial | partial | — | — |
| revenue-crm | verified | verified | **verified** | not declared | not verified | not verified | local-only | partial | — | — |
| workforce-hrm-pm | verified | **verified** | **verified** | **verified** (tsc in build; no separate script) | **verified** (12) | not verified | local-only | partial | — | — |

Nine products now install, typecheck and build. Seven have executed tests. Three test runs
(gym, restaurant root, revenue-crm) are recorded as failures or partial for named reasons.

No product is Staging Ready or Production Ready: no staging or production environment exists,
and no deployment was performed or authorised.

## Evidence per product

### infrastructure-os — Build, Typecheck and Tests Verified

```
npm install --no-package-lock        → 582 packages (2m)
npm run typecheck                    → tsc -p tsconfig.json --noEmit (exit 0)
npm run build                        → typecheck + vite build (exit 0, 26.5s)
npm test                             → vitest: 10 files, 131 tests passed (5.1s)
```

Recorded limitation: the client entry chunk is 3,586.69 kB (760.16 kB gzip); Vite warns it
exceeds the 1,600 kB threshold. This is a real launch blocker, not a build failure.

Isolation: `PGLITE_DIR` was pointed at `applications/infrastructure-os/run/iso-pglite`; the
suite is unit-level and never opened the live `.data/pglite` (mtime unchanged: 03:54:56).

### school-management — Build, Typecheck and Tests Verified (after four fixes)

```
npm ci                               → FAILED: lockfile out of sync with renamed workspaces
npm install                          → 382 packages, lockfile regenerated
npm run typecheck                    → shared + api + web tsc (exit 0)
npm run build                        → vite 1,659 modules + esbuild API bundle (exit 0)
npm test                             → API 19/19, web 9/9 (exit 0)
```

Defects found and fixed (all in the nested repository's working tree — see SEC-02):

| # | Defect | Fix |
| --- | --- | --- |
| 1 | `package-lock.json` missing `@essenziat/api`, `school-shared`, `school-web`; `npm ci` impossible | regenerated with `npm install` |
| 2 | `backend`, `frontend`, `shared` tsconfigs extended `../../tsconfig.base.json` (outside the app) | `../tsconfig.base.json` |
| 3 | Vite alias and frontend tsconfig `include` pointed at `applications/packages/shared` (pre-restructure layout), breaking build and the frontend test | `../shared/src/...` |
| 4 | backend `build` script ran `../../scripts/build-api.mjs` (outside the app) | `../scripts/build-api.mjs` |

Isolation: the suite sets its own `PGLITE_DIR` to a `mkdtemp` directory and seeds an isolated
tenant; no external `DATABASE_URL`. `data/pg` does not exist and was not created.

Remaining: frontend bundle is 526.63 kB (137.92 kB gzip); production auth relies on
`DEV_AUTH_BYPASS`, so the deployed identity path is unverified.

### gym-management — Build and Typecheck Verified; Tests Absent

```
npm install                          → 1,086 packages (5m)
npm run typecheck                    → shared + server + web + desktop (exit 0)
npm run build                        → shared tsc, web vite, server tsup (558 kB), desktop shell (exit 0)
npm test                             → FAILED: vitest "No test files found" (exit 1)
```

Defects found and fixed:

| # | Defect | Fix |
| --- | --- | --- |
| 1 | `backend`, `frontend`, `shared` tsconfigs extended `../../tsconfig.base.json` | `../tsconfig.base.json` |
| 2 | Vite alias resolved `$projectRoot/packages/shared/src/index.ts` (= `applications/packages/...`) | `../shared/src/index.ts` |
| 3 | Frontend tsconfig `paths` and backend tsconfig `include` used the pre-restructure `packages/shared` | `../shared/...` |
| 4 | **`localIdentityAllowed` was called and imported but never defined or exported**, so `tsc` failed and the API could not compile | implemented: production always refuses header identity, `ALLOW_LOCAL_IDENTITY=0` opts out, loopback peer required |

The test gap is real, not a tooling problem: the repository declares `vitest run` in the server
and shared workspaces but contains **zero** `*.test.*`/`*.spec.*` files. Not papered over with
`--passWithNoTests`.

Isolation: `DATA_DIR` and `PGLITE_DATA_DIR` were pointed at `applications/gym-management/run/`;
no live `.data` directory exists.

### event-venue-management — Build, Typecheck and Integration Tests Verified

```
npm install                          → 560 packages (4m)
npx prisma generate                  → client generated (exit 0)
npm run typecheck                    → backend + frontend tsc (exit 0)
npm run build                        → backend tsc + frontend vite (exit 0, 2m14s)
npx prisma db push                   → schema created in isolated database (exit 0)
npm test                             → backend 11/11 (real HTTP + PostgreSQL), frontend 9/9
```

Isolation: a dedicated PostgreSQL 18.6 cluster was initialised with `initdb` into the OS temp
directory and started on `127.0.0.1:55439`, using the server binaries already bundled with
restaurant-management. `prisma db push` created `event_test`; the suite registered its own
organizations and removed them. The cluster was stopped with `pg_ctl -m fast` after the run.
No developer database on 55432 was contacted.

Recorded limitation: frontend `charts` chunk 434.85 kB (116.78 kB gzip). Eight environment
variables used by the code remain undocumented (`validate-env.mjs`).

### workforce-hrm-pm — Build and Tests Verified

```
npm install                          → 548 packages (3m)
npm run build                        → FAILED first: backend compiled before shared/dist existed
npm run build                        → shared → server → client (exit 0, 2m48s)
npm test                             → jest: 4 suites, 12 tests passed (43.9s)
```

Defect found and fixed: root `build` ran `npm run build --workspaces`, which executes
alphabetically (backend before shared), so `@essenziat/workforce-shared` had no `dist` and eight
`TS2307` errors appeared. The script now builds shared → server → client explicitly, matching the
gym workspace's pattern.

Isolation: `DATA_STORE_PATH` pointed at `applications/workforce-hrm-pm/run/iso-store.json` and
`DATABASE_URL` was cleared, so the file-store adapter was used. The live
`backend/data-store.json` was not modified (mtime 2026-11-18 23:04:42).

No separate `typecheck` script exists at the root; `tsc` runs as part of each build, and ts-jest
type-checks the suites.

### restaurant-management — Build and Typecheck Verified; Tests Partial

```
pnpm install                         → 268 packages linked (7m34s); lockfile updated
npm run typecheck                    → 8 workspace projects (exit 0, after fixes)
npm run build                        → packages + frontend (292.14 kB) + backend tsc (exit 0)
npm test                             → FAILED: frontend declares vitest but has no test files
pnpm --filter @esenziat/api test     → 2 files, 13 tests passed (exit 0)
```

Defects found and fixed:

| # | Defect | Fix |
| --- | --- | --- |
| 1 | `pnpm` was a devDependency at `^12.18.0` while `packageManager` pinned `pnpm@10.12.1`; 12.18.0 ships `bin: { pnpm: "pnpm" }`, producing a local shim that cannot run, so every recursive script died | removed the dependency; the package manager is no longer a project dependency |
| 2 | Root scripts used `pnpm -r … exec -- tsc`, which routed through that broken shim | use each package's own declared `typecheck`/`build` script via `pnpm -r … run` |
| 3 | Single-quoted filter globs (`'./packages/*'`) are literal under `cmd.exe`, so npm scripts matched no projects | unquoted filters |
| 4 | `--if-present` was placed after the script name and was forwarded to vitest as an argument | moved before the filters |
| 5 | `frontend` and `backend` tsconfigs extended `../../tsconfig.base.json` (outside the app); `packages/*` were already correct | `../tsconfig.base.json` |

Test status is partial and honest: the 13 business-logic tests pass, but the declared root
`test` script exits non-zero because `frontend` has no test files. Not hidden with
`--passWithNoTests`; the frontend test gap is a product gap.

Isolation: tests are pure business-logic; `ESENZIAT_PG_DATA_DIR` pointed at `run/iso-pg` and no
PostgreSQL server was started. No live database was opened.

### team-management — Build and Typecheck Verified (unchanged)

```
npm install → 135 packages · npm run build → vite 494.59 kB · npm run typecheck → exit 0
```

Windows postbuild path crash fixed earlier (`URL.pathname` → `fileURLToPath`).

### shopping-web — Build Verified (unchanged)

`npm install` → 158 packages · `npm run build` → 2,717 modules, 420.71 kB. No typecheck/test
script declared.

### luxury-hotel — Build and Typecheck Verified (unchanged)

Worker bundle 289.06 kB + client 2,747 modules; `tsc --noEmit` exit 0. Client entry 755.76 kB.

### inventory-management — Build, Typecheck and Tests Verified (unchanged)

`tsc --noEmit` + Vite build; 9 API suites and chart contracts pass against a temporary database;
`NEXUS_DB_PATH` now honoured.

### revenue-crm — Build Verified (unchanged)

`npm install` → 163 packages · `npm run build` exit 0, `index` chunk 531.11 kB. No typecheck
script; no test script.

## Isolation summary

| Product | Switch used | Live data checked |
| --- | --- | --- |
| infrastructure-os | `PGLITE_DIR=run/iso-pglite` | `.data/pglite` mtime 03:54:56, unchanged |
| school-management | suite-owned `mkdtemp` PGlite | `data/pg` never created |
| gym-management | `DATA_DIR`, `PGLITE_DATA_DIR` under `run/` | no `.data` directory exists |
| restaurant-management | none needed (pure tests); `ESENZIAT_PG_DATA_DIR=run/iso-pg` | no server started |
| event-venue-management | temp PostgreSQL 18 cluster on 55439, database `event_test` | developer DB on 55432 untouched; cluster stopped |
| workforce-hrm-pm | `DATA_STORE_PATH=run/iso-store.json`, `DATABASE_URL` empty | `backend/data-store.json` mtime 2026-11-18, unchanged |

## Cross-product verification (executed)

| Check | Result |
| --- | --- |
| `tooling/validation/validate-all.mjs` | **6/6 steps passed** after all application edits |
| `platform/products/build.mjs --check` | 11 products registered, artefacts current |
| `tooling/ci/pipeline.mjs` | 2 passed on the earlier pair; release record written |
| Product registry discovery | 11/11 manifests valid, graph acyclic |

## Remaining blockers

1. **SEC-01** repository remains public with proprietary source (owner decision).
2. **SEC-02** gym and school source — including the fixes above — exists only in their nested
   working trees. They are still unbacked.
3. gym-management has no tests; restaurant frontend has no tests.
4. Runtime startup and health checks were not executed for any product; no auth flow was driven
   end to end in this pass.
5. Bundle sizes above the warning threshold: infrastructure-os 3.59 MB, luxury-hotel 756 kB,
   revenue-crm 531 kB, school 527 kB.
6. No staging/production environment, deployment record, monitoring or rollback drill.
7. Tenant isolation is query-level except school; RLS review outstanding for the other
   PostgreSQL products.
