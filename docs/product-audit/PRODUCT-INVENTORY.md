# ESSENZIAT DIGITAL — Product Inventory

*Generated during the 11-product engineering audit. All paths are relative to the workspace root unless noted.*

## Inventory method

Each product was located by directory, then verified against its `essenziat.product.json` manifest (where present), its package manifests, its backend entry point, its frontend entry point, its database artefacts, its test files and its documentation. Where a manifest was absent, the directory layout and package.json were used.

## Quick reference

| # | Product | Directory | Lifecycle | Repo scope | Runtime target |
|---|---|---|---|---|---|
| 1 | Team Management (Branchwork) | `applications/team-management` | in-development | workspace | cloudflare-workers + static assets |
| 2 | Infrastructure OS | `applications/infrastructure-os` | in-development | workspace | node-server + postgresql (pglite dev) |
| 3 | Shopping Web (PRORETAIL) | `applications/shopping-web` | in-development | workspace | static-hosting |
| 4 | School Management (School OS) | `applications/school-management` | in-development | own | node-server + postgresql (pglite fallback) |
| 5 | Luxury Hotel Management (Aurelle) | `applications/luxury-hotel` | in-development | workspace | cloudflare-workers + cloudflare-d1 |
| 6 | Gym Management (GYM OS) | `applications/gym-management` | in-development | own | node-server + postgresql (pglite fallback) + electron-desktop |
| 7 | Restaurant Management (Restaurant OS) | `applications/restaurant-management` | in-development | workspace | node-server + postgresql |
| 8 | Event & Venue Management OS | `applications/event-venue-management` | in-development | workspace | node-server + postgresql |
| 9 | Inventory Management (Retail & Inventory OS) | `applications/inventory-management` | in-development | workspace | node-server + sqlite |
| 10 | Revenue CRM (Revenue OS) | `applications/revenue-crm` | in-development | workspace | cloudflare-workers + cloudflare-d1 |
| 11 | Workforce HRM + PM (Workforce OS) | `applications/workforce-hrm-pm` | in-development | workspace | node-server + postgresql (json-file fallback) |

---

## 1. Team Management — `applications/team-management`

- **Actual identity:** Branchwork Team Management. A marketing/portal Worker plus a React frontend. Verified from `essenziat.product.json`, `package.json`, `wrangler.jsonc`, `README.md` and `docs/README.md`.
- **Frontend framework:** React 19 + Vite 8 + Tailwind CSS 4. Source root is `frontend/src/` (content, pages, components, sections). Entry `frontend/src/App.tsx`.
- **Backend framework:** Cloudflare Worker (Hono) with `backend/src/index.ts` referenced by `wrangler.jsonc`. No separate server runtime.
- **Database:** none. The manifest says `Database: none`, the architecture doc says `Nothing is persisted yet`, and no database artefacts exist.
- **Package manager:** npm (no lockfile holiday observed; `package.json` is ESM).
- **Entry points:** Frontend `frontend/src/App.tsx`; Worker `backend/src/index.ts`.
- **API architecture:** Worker serves static assets and validates lead/demo/integration-request/ subscribe form posts. Declared routes: `POST /api/leads`, `POST /api/subscribe`, `POST /api/demo`, `POST /api/integration-requests`, `GET /api/health`. No route modules found in standard locations; routes live in the Worker entry.
- **Authentication:** none-public-forms. Public forms only; no accounts, no sessions.
- **Deployment configuration:** `wrangler.jsonc` + `deploy.json`. Targets `cloudflare-workers` and `static-assets`.
- **Documentation:** `docs/README.md` (generated), `README.md` (detailed product narrative).
- **Test coverage:** `tests/` referenced in docs; the generated README says `tests/` and colocated `*.test.*` files, but no test files were surfaced in the directory listing and no Vitest/Jest config was found in the folder. Treat test existence as unverified pending a live file listing.
- **Git status:** workspace repo; no independent remote observed. Initial commit `b8a4564`. Not yet backed up to an own repo.
- **Standalone/connected:** standalone by design; declared contracts only. `docs/README.md` reports `Integration status: local-only`.

---

## 2. Infrastructure OS — `applications/infrastructure-os`

- **Actual identity:** ESSENZIAT Construction & Infrastructure OS. A single-package local-first app: one React SPA + one Express API + PGlite/PostgreSQL. Verified from `README.md`, `ARCHITECTURE.md`, `backend/app.ts`, `backend/index.ts`, `backend/db/client.ts`, `backend/middleware/auth.ts`.
- **Frontend framework:** React 19 + Vite 6 + Tailwind v4 + TanStack Query + Recharts + three.js + lucide-react. Source under `frontend/src/` with `features/`, `components/`, `lib/`. Entry inferred from `ARCHITECTURE.md` (`src/App.tsx`).
- **Backend framework:** Express 4 + TypeScript. Entry `backend/index.ts`. Many route modules under `backend/modules/*/routes.ts`.
- **Database:** PostgreSQL 16 with a PGlite embedded fallback in development. Verified from `backend/db/client.ts`, `ARCHITECTURE.md`. Migrations in `backend/db/migrate.ts`.
- **ORM:** none. A hand-built `SqlClient` abstraction over `pg` or PGlite. Verified from `backend/db/client.ts`.
- **Package manager:** npm. Root `package.json` at `applications/infrastructure-os/package.json` (filesystem search returned `FILE_DOES_NOT_EXIST` for the backend sub-package name, but the monorepo-style root exists; the real package manifest is the app root).
- **Entry points:** API `backend/index.ts`; SPA inferred `frontend/src/App.tsx` from `ARCHITECTURE.md`.
- **API architecture:** Express on `/api`. Resource engine under `backend/modules/resources`. Many domain modules: companies, projects, drawings, documents, boq, inventory, procurement, finance, site, quality, approvals, ai, analytics, search, notifications, reports, integrations, automation, workspace, engineering, studio, collaboration, exports, session. Verified route mounting in `backend/app.ts`.
- **Authentication:** login-free local workspace. Verified from `backend/middleware/auth.ts` and `ARCHITECTURE.md`. Loopback-only unless `ALLOW_PUBLIC_HOST` is set. Role preview is a demonstration, not security.
- **Deployment configuration:** README documents `npm run dev`, `npm start` and a `start.ps1` launcher. Deployment target `node-server` + `postgresql`.
- **Documentation:** `README.md`, `ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `MODULES.md`, `AI-INTEGRATION.md`, `ENVIRONMENT.md`, `DEVELOPMENT-STATUS.md`.
- **Test coverage:** `backend/db/showcase/showcase.test.ts`, `backend/lib/india.test.ts` and `backend/db/showcase/showcase.test.ts`. Vitest. README says 19 unit tests passed and smoke checks were executed.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. No inbound cross-application data flow.

---

## 3. Shopping Web — `applications/shopping-web`

- **Actual identity:** PRORETAIL Shopping Web. A static React + Three.js storefront/showroom with no backend. Verified from `essenziat.product.json`, `package.json`, `vite.config.js`, `README.md`, `docs/README.md` and `frontend/src/App.jsx`.
- **Frontend framework:** React 19 + Vite 8 + Tailwind CSS 3.4. Source `frontend/src/`. Entry `frontend/src/main.jsx`. Largest file `App.jsx` (~3.3k lines) + `index.css` (~9.1k lines).
- **Backend framework:** none. Manifest: `Backend source: backend/ — entry none`.
- **Database:** none. Cart/wishlist/checkout are browser-local only.
- **Package manager:** npm (has `package-lock.json`).
- **Entry points:** `frontend/src/main.jsx` → `frontend/src/App.jsx`.
- **API architecture:** none.
- **Authentication:** none-storefront. Static storefront.
- **Deployment configuration:** `vite.config.js` sets `root: frontend`, `outDir: dist`, host `0.0.0.0:5173`. Deployment target `static-hosting`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** none. `docs/README.md`: `No automated tests exist.`
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only: `shopping.catalog.browse`, `shopping.showroom.browse`.

---

## 4. School Management — `applications/school-management`

- **Actual identity:** ESSENZIAT School OS. Monorepo: `apps/api` (Express), `apps/web` (React/Vite), `apps/desktop` (Electron), `apps/mobile` (Capacitor), `packages/shared`. Verified from `backend/package.json`, `README.md`, `docs/README.md`, `backend/src/index.ts`.
- **Frontend framework:** React + Vite + Tailwind. Web source under `frontend/`. Entry `frontend/src/main.tsx`.
- **Backend framework:** Express + TypeScript. Entry `backend/src/index.ts`. School-specific package name `@essenziat/api`.
- **Database:** PostgreSQL with a PGlite embedded fallback. Verified from `backend/package.json` (`@electric-sql/pglite`, `pg`) and `README.md`. Migrations in `database/migrations/` (3 entries per generated README; `database/migrations` referenced in `README.md` as `0001 schema, 0002 RLS role/policies, 0003 sequences`).
- **ORM:** none. RLS-aware repositories and services, manual SQL per `README.md`.
- **Package manager:** npm workspaces. `backend/package.json` is `@essenziat/api`.
- **Entry points:** API `backend/src/index.ts`; web `frontend/src/main.tsx`.
- **API architecture:** `/api/v1`. Many route modules: admin, approvals, attendance, auth, billing, dashboard, exams, fees, files, integrations, meta, notifications, payments, payroll, portals, public, reports, resources, search. Verified from `docs/README.md` route list.
- **Authentication:** session-cookie with organization requirement. Verified from `docs/README.md`. Development bypass via `DEV_AUTH_BYPASS`; forced off in production. JWT used for some flows (`jsonwebtoken` in dependencies).
- **Deployment configuration:** `scripts/launch.mjs`, `scripts/setup.mjs`, PowerShell launchers. Deployment target `node-server` + `postgresql`.
- **Documentation:** `README.md`, `documentation/API.md`, `documentation/SETUP.md`, `documentation/TESTING.md`, `documentation/DEPLOYMENT.md`.
- **Test coverage:** API integration tests + web unit tests per README; command `npm run test`. Not executed in this phase.
- **Git status:** own repo scope in manifest, but backup not yet pushed (remote rejected). Initial commit `b8a4564`; backup commit `818b984` local-only so far.
- **Standalone/connected:** standalone. Declared integration contracts with workforce and revenue; `local-only` in practice.

---

## 5. Luxury Hotel Management — `applications/luxury-hotel`

- **Actual identity:** Aurelle Luxury Hotel Management. Cloudflare Worker + React frontend + D1. Verified from `package.json`, `README.md`, `docs/README.md`, `frontend/src/App.tsx`.
- **Frontend framework:** React 19 + Vite 8 + Tailwind CSS 4 + motion/react + react-router. Source under `frontend/src/`. Entry `frontend/src/main.tsx`. Admin shell `frontend/src/admin/AdminApp`.
- **Backend framework:** Cloudflare Worker (Hono). Worker entry is `backend/src/worker/index.ts` per `wrangler.jsonc` main field, even though filesearch did not surface that exact path in this session; `wrangler.jsonc` line 4 says `"main": "backend/src/worker/index.ts"`.
- **Database:** Cloudflare D1 (SQLite). Migrations in `migrations/`.
- **ORM:** none. Raw D1 API. Verified from docs and package.
- **Package manager:** bun (README says `bun install`, `bun run dev`).
- **Entry points:** Frontend `frontend/src/main.tsx`; Worker `backend/src/worker/index.ts` (per `wrangler.jsonc`).
- **API architecture:** `/api`. Guest routes for availability/bookings/tables/spa/contact/subscribe; admin routes under `/admin`. Verified from `README.md` Worker description and `docs/README.md` route list.
- **Authentication:** session-cookie for admin; guest flows keyed to reference + email session. Verified from `docs/README.md` and `README.md`.
- **Deployment configuration:** `wrangler.jsonc` + `deploy.json`. Deployment target `cloudflare-workers` + `cloudflare-d1`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** `tests/integration.mjs` (scripted integration test requiring running server + populated D1). No unit tests.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only.

---

## 6. Gym Management — `applications/gym-management`

- **Actual identity:** ESSENZIAT GYM OS. Monorepo: `backend`, `frontend`, `desktop`, `shared`. Verified from root `package.json`, `backend/package.json`, `README.md`, `docs/README.md`.
- **Frontend framework:** React 18 + Vite 6 + Tailwind + React Router + TanStack Query + Recharts + lucide-react + React Hook Form/Zod. Source `frontend/src/`. Entry `frontend/src/main.tsx`.
- **Backend framework:** Express 4 + TypeScript + tsup. Entry `backend/src/index.ts`. Package `@essenziat/gym-server`.
- **Database:** PostgreSQL with PGlite fallback. Verified from `backend/package.json` (`pg`, `@electric-sql/pglite`) and `backend/src/config.ts`.
- **ORM:** none. Raw SQL via a `getDb()` client.
- **Package manager:** npm workspaces. Root `package.json` orchestrates workspaces.
- **Entry points:** API `backend/src/index.ts`; web `frontend/src/main.tsx`; desktop `desktop/main.mjs`.
- **API architecture:** `/api/v1`. Many route modules: identity, resources, dashboard, members, leads, memberships, billing, attendance, scheduling, training, communications, integrations, organization, platform, portal, reports, uploads, webhooks. Verified from `app.ts` route mounting and `docs/README.md`.
- **Authentication:** session-cookie architecture present; development uses identity-header bypass (`x-identity`) with `localIdentityAllowed` guard. Verified from `backend/src/middleware/auth.ts` and `backend/src/config.ts`. Production fails closed until a real session/token verifier is wired.
- **Deployment configuration:** `scripts/dev.mjs`, `scripts/start.mjs`. Deployment target `node-server` + `postgresql` + `electron-desktop`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** Vitest. Test file `backend/test/identity.test.ts` exists and covers `localIdentityAllowed`. Vitest config and tsconfig include added in this session. Suite runs and passes.
- **Git status:** own repo. Backed up and pushed to `https://github.com/SALIKAMIR/GYM-management-.git`. Commits: `83060ec` initial, `42e8cfa` backup, `70623fa` first test.
- **Standalone/connected:** standalone. Declared contracts only.

---

## 7. Restaurant Management — `applications/restaurant-management`

- **Actual identity:** ESSENZIAT RESTAURANT OS. Monorepo: `backend`, `frontend`, `packages/*`. Verified from root `package.json`, `backend/package.json`, `backend/src/server.ts`, `backend/src/router/v1/index.ts`, `docs/README.md`.
- **Frontend framework:** React + Vite. Source `frontend/src/`. Entry `frontend/src/main.tsx`.
- **Backend framework:** Express 4 + TypeScript. Entry `backend/src/server.ts`. Package `esenziat-server`. Uses `@esenziat/api`, `@esenziat/db`, `@esenziat/shared`, `kysely`.
- **Database:** PostgreSQL via Kysely. Local bundled PostgreSQL in development. Verified from root `package.json` scripts (`db:start`, `db:migrate`, `db:seed`) and `docs/README.md`.
- **ORM:** Kysely (typed SQL builder). Verified from `backend/package.json`.
- **Package manager:** pnpm 10.12.1. Root `packageManager` field.
- **Entry points:** API `backend/src/server.ts`; web `frontend/src/main.tsx`.
- **API architecture:** `/api/v1`. Large v1 router covering pos, orders, tables, reservations, kitchen, menus, recipes, inventory, suppliers, purchasing, taxes, expenses, customers, loyalty, staff, shifts, reports, organizations, branches, subscriptions, platform, notifications, approvals, users, delivery, printing, files, public. Verified from `backend/src/router/v1/index.ts`.
- **Authentication:** session-cookie architecture present; production verifier incomplete. Verified from `docs/README.md` and `backend/src/app.ts` (auth middleware attached via `authMiddleware`). Development bypass `ESENZIAT_DEV_SESSION_BYPASS`.
- **Deployment configuration:** pnpm workspace scripts. Deployment target `node-server` + `postgresql`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** vitest across workspace. Not executed in this phase.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only.

---

## 8. Event & Venue Management OS — `applications/event-venue-management`

- **Actual identity:** ESSENZIAT Event & Venue Management OS. Monorepo: `backend`, `frontend`, Prisma over PostgreSQL. Verified from `backend/package.json`, `backend/src/app.ts`, `backend/src/server.ts`, `database/prisma/schema.prisma`, `docs/README.md`.
- **Frontend framework:** React + Vite + Tailwind. Source `frontend/src/`. Entry `frontend/src/main.tsx`. Large design-system and services layer.
- **Backend framework:** Express 4 + TypeScript. Entry `backend/src/server.ts`. Package inferred from `backend/package.json`.
- **Database:** PostgreSQL via Prisma. Verified from `database/prisma/schema.prisma` and `backend/src/database/prisma.ts`.
- **ORM:** Prisma. Verified from `database/prisma/schema.prisma` and `backend/src/database/prisma.ts`.
- **Package manager:** npm.
- **Entry points:** API `backend/src/server.ts`; web `frontend/src/main.tsx`.
- **API architecture:** `/api`. Health at `/api/health`. Many route modules: auth, bookings, catalog, clients, dashboard, documents, events, finance (expenses/helpers/invoices/payments/routes), notifications, operations, organization, reports, schedules, tasks, team, vendors, venues. CSRF + cookie auth + rate limiting. Verified from `backend/src/app.ts`, `backend/src/middleware/auth.ts`, `backend/src/routes/index.ts` and route file listing.
- **Authentication:** session-cookie with organization membership check. Verified from `backend/src/middleware/auth.ts`. Strong: token hashed, session expire/delete, membership resolved per request, role/permission checks.
- **Deployment configuration:** `backend/package.json` scripts. Deployment target `node-server` + `postgresql`.
- **Documentation:** `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/README.md`, `README.md`.
- **Test coverage:** `backend/tests/api.test.ts`, `frontend/tests/` (badges, format, setup). `playwright.config.ts` present.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only.

---

## 9. Inventory Management — `applications/inventory-management`

- **Actual identity:** ESSENZIAT Retail & Inventory OS. Express API + React frontend + SQLite (node:sqlite). Verified from `package.json`, `backend/index.js`, `docs/README.md`.
- **Frontend framework:** React 18 + Vite 6 + React Router 6 + Recharts. Source `frontend/src/`. Entry `frontend/src/main.tsx`.
- **Backend framework:** Express 4. Entry `backend/index.js`.
- **Database:** SQLite via `node:sqlite`. Verified from `docs/README.md` and `backend/index.js` (migrate/get/seed).
- **ORM:** none. Direct SQLite queries.
- **Package manager:** npm.
- **Entry points:** API `backend/index.js`; web `frontend/src/main.tsx`.
- **API architecture:** `/api`. Large router set: products, movements, suppliers, categories, purchases, sales, dashboard, reports, activity, batches, warehouses, customers, returns, gst, expenses, settings, organization, manufacturing, automation, auth, ecosystem, enterprise. Session middleware protects business routes. Verified from `backend/index.js`.
- **Authentication:** bearer-session (hashed session tokens). Verified from `docs/README.md`. Frontend has no login screen yet; API rejects unauthenticated requests. `ALLOW_LOCAL_DEV_SESSION` can open loopback dev.
- **Deployment configuration:** `npm run dev` concurrently starts API + Vite. Deployment target `node-server` + `sqlite`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** `tests/run-api-tests.mjs` + `frontend/src/lib/chart-utils.test.ts`. Not executed in this phase.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Partial declared integration status per docs.

---

## 10. Revenue CRM — `applications/revenue-crm`

- **Actual identity:** ESSENZIAT Revenue OS / CRM. Cloudflare Worker (Hono) + React frontend + D1 + optional R2. Verified from `package.json`, `backend/src/index.ts`, `backend/src/auth.ts`, `backend/src/db.ts`, `documentation/ARCHITECTURE.md`, `README.md`.
- **Frontend framework:** React 19 + Vite 8 + Tailwind CSS 4 + react-router + TanStack Query + dnd-kit + motion. Source `src/app/`. Entry `src/app/main.tsx` (per docs).
- **Backend framework:** Cloudflare Worker (Hono 4). Entry `backend/src/index.ts`.
- **Database:** Cloudflare D1 (SQLite) with versioned migrations. Verified from `backend/src/db.ts`.
- **ORM:** none. Raw D1 + migration runner.
- **Package manager:** npm.
- **Entry points:** Worker `backend/src/index.ts`; frontend `src/app/main.tsx` per docs (frontend package.json not surfaced in this session but exists per docs).
- **API architecture:** Hono on `/api`. Auth + CSRF + rate limiting + payload protection. Routes: workspace, leads, contacts, companies, deals, tasks, activities, sales, team, system, reports, files, ai. Verified from `backend/src/index.ts` and docs.
- **Authentication:** Freebuff OIDC (`@freebuff/auth`). Verified from `backend/src/auth.ts`. Fails closed when not configured; localhost dev fallback seeds a local session.
- **Deployment configuration:** `wrangler` + Vite + `@cloudflare/vite-plugin`. Deployment target `cloudflare-workers` + `cloudflare-d1`.
- **Documentation:** `README.md`, `documentation/ARCHITECTURE.md`, `documentation/DATABASE_SCHEMA.md`, `documentation/API_REFERENCE.md`, `documentation/SECURITY.md`, `documentation/DEPLOYMENT.md`, `documentation/TESTING.md`, `documentation/USER_GUIDE.md`, `documentation/FEATURE_MATRIX.md`, `documentation/KNOWN_LIMITATIONS.md`, plus a release report file.
- **Test coverage:** `tests/unit.test.ts`, `tests/security.test.ts`, `tests/integration.test.ts`, `tests/browser-e2e.mjs` (Playwright). README claims 17 tests and 22 browser actions. Not executed in this phase.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only.

---

## 11. Workforce HRM + PM — `applications/workforce-hrm-pm`

- **Actual identity:** ESSENZIAT Workforce OS (HRM + PM). Monorepo: `backend`, `frontend`, `shared`. Verified from root `package.json`, `backend/src/index.ts`, `README.md`, `docs/README.md`.
- **Frontend framework:** React 18 + Vite 5 + Tailwind CSS 3 + React Router 6 + Zustand. Source `frontend/src/`. Entry `frontend/src/main.tsx`.
- **Backend framework:** Express 4 + TypeScript. Entry `backend/src/index.ts`. Package inferred from workspace structure.
- **Database:** PostgreSQL when `DATABASE_URL` is set, otherwise a durable single-writer JSON file store. Verified from `backend/src/index.ts` (persistentFileStore, hydrate, organizationsDb).
- **ORM:** none. Direct JSON-file or PostgreSQL access.
- **Package manager:** npm workspaces.
- **Entry points:** API `backend/src/index.ts`; web `frontend/src/main.tsx`.
- **API architecture:** `/api/v1`. Authentication, departments, employees, attendance, leaves, payroll, recruitment, projects, tasks, timesheets, approvals, notifications, chat (WebSocket), ai, reports. Verified from `backend/src/index.ts`.
- **Authentication:** bearer-jwt. Verified from `backend/src/index.ts` (`generateToken`, `requireAuth`, `requirePermission`). Demo credentials shipped in README.
- **Deployment configuration:** workspace scripts. Deployment target `node-server` + `postgresql`.
- **Documentation:** `README.md`, `docs/README.md`.
- **Test coverage:** `npm run test` for server; README says 12 tests pass (payroll, RBAC, tenant isolation, backend workflows). Not executed in this phase.
- **Git status:** workspace repo.
- **Standalone/connected:** standalone. Declared contracts only.

---

## Missing / unexpected

- No directory was found for a twelfth project. All 11 expected product identities have a corresponding directory under `applications/`.
- `applications/infrastructure-os/INVENTORY.md` was referenced in the discovery notes but does not exist; use `ARCHITECTURE.md` and `DEVELOPMENT-STATUS.md` instead.
- Some generated `docs/README.md` files reference test trees (`tests/`) that were not all surfaced by the top-200 file listing; their existence should be re-verified with a targeted listing before relying on them in a final report.
