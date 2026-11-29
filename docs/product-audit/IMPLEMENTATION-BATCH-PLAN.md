# ESSENZIAT DIGITAL — Implementation Batch Plan

*Converted from the existing 12-document audit set. This plan does not modify application source and does not begin implementation. It is a dependency-aware execution plan for completing all 11 products systematically.*

**Source audit:** `docs/product-audit/` (12 documents, ~2,318 lines).  
**Audit status:** completed; runtime verification was limited to Gym typecheck + `localIdentityAllowed` guard test, both passing.  
**Convention:** every implementation batch must have measurable acceptance criteria before it is declared complete.

---

## How to use this plan

1. Read the product-by-product analysis first so each batch's scope is grounded in the current condition.
2. Use the consolidated matrix to see complexity, prompt estimates, dependencies, and recommended order at a glance.
3. Read the batch narratives to understand exactly what each batch contains and what it preserves.
4. Read the dependency and execution sequence before starting any batch; it encodes ordering and parallelization rules.
5. Use the quick-wins and first-release document to pick the first concrete prompt(s).

This plan intentionally separates **verification-first work**, **critical auth work**, **completion work**, and **long-term enhancement work**. That separation is the main defense against wasted prompts and unnecessary rework.

---

## 1. Product-by-product implementation analysis

### 1.1 Team Management (Branchwork)

**Current actual condition**  
A Cloudflare Worker marketing/portal site with a React frontend, validated lead/demo/integration-request/subscribe forms, and a 201 acknowledgement flow. There is no database, no accounts, and no persistence by design. The marketing site itself (hero, product mocks, case studies, integrations grid, pricing, about, demo booking, cookies, style guide) is complete and polished.

**Existing working modules**  
- Marketing site content and pages
- Form validation in browser and Worker
- Form acknowledgement routes (`POST /api/leads`, `POST /api/subscribe`, `POST /api/demo`, `POST /api/integration-requests`, `GET /api/health`)

**Incomplete modules**  
- Lead capture: acknowledgement only, no persistence
- Demo booking: acknowledgement only, no persistence
- Integration requests: acknowledgement only, no persistence
- Admin dashboard: not implemented
- Data persistence: missing by design

**Broken functionality**  
None verified broken. The app does what it currently intends to do: serve a marketing site and acknowledge form posts.

**Missing features**  
Depends entirely on the product's real goal:
- If the goal is a marketing/lead-capture portal: persistence for leads/demos/integration requests, CRM connection, admin retrieval.
- If the goal is an employee app: a large amount of real functionality (org chart, directory, feed, chat, tasks, shifts, auth, multi-tenant data) that does not exist today.

**UI/UX improvements required**  
None for the marketing site itself unless the product expands. The marketing site is already polished.

**Backend and database requirements**  
- A database if the product goal includes persistence.
- A backend persistence layer for whatever is captured.
- Possibly a CRM/webhook delivery path if leads should flow outward.

**Security requirements**  
- Public forms only today; no auth needed for the marketing site.
- If persistence is added, basic input validation, rate limiting on form posts, and spam/abuse handling are needed.
- If accounts or an admin area are added, a real auth model is needed.

**Testing requirements**  
- Form validation tests.
- Persistence tests if a database is added.
- Integration/webhook delivery tests if leads flow outward.

**Deployment requirements**  
- Cloudflare Workers + static assets, as declared.
- If a database is added, choose the backing store and its deployment model; Cloudflare D1 is a candidate because the product already targets Workers, but the decision must be intentional.

**Major technical blockers**  
- Undefined product goal. If the goal is a lead-capture portal, the blocker is small (add a database + persistence). If the goal is an employee app, the blocker is large (the product is a marketing site today, not an employee app).
- No declared integration implemented; any outbound CRM integration is a real integration task, not a form post.

**Implementation implication**  
This product is a quick win only if its goal is explicitly narrowed to a lead-capture/portal with persistence. If the goal is an employee app, it is a medium-to-large product and should be treated as a new product build, not a completion of the current site.

---

### 1.2 Infrastructure OS

**Current actual condition**  
A local-first construction/infrastructure management platform: one React SPA + one Express API + PostgreSQL with a PGlite embedded fallback. The module surface is very large and, for its local-first purpose, already strong: dashboard, Gantt, CAD studio, 3D viewer, BOQ/take-off, procurement/inventory, site operations, quality/safety, finance, collaboration, exports, backup/restore, analytics, automation, search, and an AI assistant skeleton.

**Existing working modules (source-verified)**  
- Gantt (dependencies, lag, critical path, zoom)
- BOQ & take-off (formulas, approvals, revisions, import/export)
- Procurement & inventory (requisitions, POs, receipts, consumption, transfers, negative-stock prevention)
- Site operations (daily reports, labour/plant returns, offline drafts, sync)
- Quality & safety (inspections, NCRs, corrective actions, incidents)
- Finance (budgets, cost codes, invoices, payments with idempotency, reversals, cash flow, PDF)
- Collaboration (documents, annotations, discussions, RFIs, meetings, approvals, audit)
- Exports (XLSX and PDF generation server-side)
- Backup & restore (additive validated restore, checksum, RESTORE confirmation)
- Command Center/dashboard, projects, and many domain modules present in source

**Incomplete modules**  
- CAD studio: walls/rooms/doors/windows/columns/polygons/dims/text exist; arcs, grouping, and rotate handles are missing.
- 3D viewer: extrusion with orbit exists; openings are not subtracted.
- Intelligence/AI: analytics, SQL reports, automation scheduler, search, and an AI assistant skeleton exist; AI streaming/tool execution is not implemented.
- Authentication: missing by design for the local-first path.

**Broken functionality**  
None verified broken. The product is intentionally local-first and login-free.

**Missing features (local-first path)**  
- CAD arcs/groups/rotate
- 3D opening subtraction
- IFC/DWG if those formats matter
- AI streaming/tool execution if a richer AI assistant is wanted

**Missing features (multi-user SaaS path)**  
- Real authentication/session
- Multi-user isolation
- Deployment hardening for shared use

**UI/UX improvements required**  
- None for the local-first product's existing workflows beyond normal evolution.
- If multi-user SaaS is the target, identity/access UX is needed.

**Backend and database requirements**  
- PostgreSQL/PGlite already exists.
- PGlite is single-process; concurrent access can corrupt the directory, so production/shared use should use real PostgreSQL.
- The SqlClient abstraction over `pg` or PGlite already exists.

**Security requirements**  
- For local-first: the loopback guard is the main operational safeguard. Anyone who can reach the port when publicly exposed has full access.
- For multi-user SaaS: real auth/access control, tenant isolation, and deployment hardening are required.

**Testing requirements**  
- The README claims 19 unit tests passed, typecheck passed, build passed, and smoke checks executed. This was not re-run in the audit session.
- CAD/3D/AI completion, if undertaken, needs tests for the new modelling behavior.
- SaaS path needs auth and tenant-isolation tests.

**Deployment requirements**  
- Node server + PostgreSQL for any shared/multi-user use.
- The README documents `npm run dev`, `npm start`, and a `start.ps1` launcher.

**Major technical blockers**  
- Direction decision: local-first single-user vs multi-user SaaS. The product is already strong for local-first; SaaS is a separate large decision.
- PGlite is not a production-equivalent shared database.

**Implementation implication**  
This is a completion-plus-enhancement product for local-first use, and a large separate project if SaaS is chosen. Do not treat SaaS as the default next step unless it is the chosen target.

---

### 1.3 Shopping Web (PRORETAIL)

**Current actual condition**  
A static React + Three.js storefront/showroom with no backend. The storefront is polished: home, category orbit, product cards, product detail, search suggestions/results, filters, sort, pagination, wishlist, cart drawer, and a two-step checkout interaction. Cart, wishlist, and checkout are browser-local only. The catalogue is generated in browser memory.

**Existing working modules**  
- Storefront/home
- Catalogue (generated 1,001 records)
- Search/filter/sort/pagination
- Wishlist (browser-local)
- Cart (browser-local)
- Checkout interaction (two-step visual demo only)

**Incomplete modules**  
- Customer accounts: not implemented
- Orders: not implemented
- Payments: not implemented
- Shipping/delivery: placeholder text only
- Admin dashboard: not implemented
- Inventory/product management: not implemented
- Reports/analytics: not implemented
- Real products/variants: generated demo data only

**Broken functionality**  
None verified broken. The storefront does what it currently intends to do: present a storefront experience without commerce.

**Missing features**  
If commerce is the goal:
- Backend with products/variants, cart, checkout, payments, orders, order management, admin, customer accounts
- Real product data instead of generated demo data
- Inventory/fulfilment linkage if that is part of the business

**UI/UX improvements required**  
- None for the storefront itself unless the goal is narrower than commerce.
- The current checkout is visual only; a real checkout needs a different UX.

**Backend and database requirements**  
- A backend is required for any commerce goal.
- A database is required for products, cart, orders, payments, and admin.
- A payment provider decision is required before payments can be implemented.

**Security requirements**  
- Payment handling requires real provider integration, webhook verification, and order-state integrity.
- Customer accounts require a real auth model if they are part of the goal.

**Testing requirements**  
- Backend API tests for products/orders/payments.
- Payment webhook and idempotency tests.
- Storefront integration tests against the real backend if the storefront becomes a real commerce UI.

**Deployment requirements**  
- Static hosting for the storefront today.
- If a backend is added, choose its runtime and deployment model intentionally; this is a new backend, not a modification of an existing one.

**Major technical blockers**  
- No backend, no persistence, no payments. If commerce is the goal, this is a large blank spot, not a small UI task.
- The biggest single decision is whether commerce is the real goal, because that determines the size of the work.

**Implementation implication**  
This product is a quick win only if the goal is explicitly a better storefront prototype. If the goal is real commerce, it is a major engineering project and the largest single blank spot in the portfolio for that goal.

---

### 1.4 School Management (School OS)

**Current actual condition**  
A multi-tenant education management SaaS with a monorepo: Express API, React/Vite web, Electron desktop, Capacitor mobile, and a shared package. The backend is large and real: session-cookie auth with organization requirement, PostgreSQL with a PGlite embedded fallback, RLS-aware repositories and services, and many route modules. The source indicates a serious education product: 80+ tables, 26 roles, RLS migrations, subscription/billing, a Razorpay-compatible flow, payroll formulas, reports, portals, and PWA/Electron/Capacitor shells.

**Existing working modules (source-verified)**  
- Institution/campus, admissions, students/guardians, staff/HR/recruitment, attendance, classes/timetable, exams/results/report cards, fees/payments (Razorpay-compatible flow), payroll (Indian payroll formulas), portals, reports/analytics (15 reports claimed), notifications, auth/session model, RLS migrations, seed data story

**Incomplete modules**  
- None clearly missing from source. The product appears broadly complete in source.
- What is incomplete is runtime verification: the audit could not confirm boot, migrations, seed, web build, or test execution here.

**Broken functionality**  
None verified broken. Some README/runtime behaviors are assumed from generated docs and were not re-verified here.

**Missing features**  
- If runtime verification reveals gaps, those become the missing features.
- Otherwise the main missing item is production hardening verification: dev auth bypass must be off in production, and per-route tenant scoping should be verified.

**UI/UX improvements required**  
- Verify usability once runtime is available.
- The role switcher is a dev convenience, not a final UX.

**Backend and database requirements**  
- PostgreSQL/PGlite already exists.
- Migrations exist in `database/migrations/` (schema, RLS role/policies, sequences).
- RLS-aware repositories and services already exist.

**Security requirements**  
- Session-cookie model with organization requirement already exists.
- Dev auth bypass must be disabled in production.
- RLS + per-route tenant scoping should be verified.

**Testing requirements**  
- API integration tests and web unit tests per README; command `npm run test`. Not executed in the audit session.
- Tenant-scoping tests should be confirmed once runtime is available.

**Deployment requirements**  
- Node server + PostgreSQL for production.
- `scripts/launch.mjs`, `scripts/setup.mjs`, and PowerShell launchers exist.

**Major technical blockers**  
- Runtime verification is the main blocker to completion claims.
- Tenant-scoping consistency across routes is not verified in the audit.

**Implementation implication**  
This is a medium-to-large completion-and-verification product. The backend is substantial; the remaining work is mostly verification, hardening, and any module-level completion that runtime reveals.

---

### 1.5 Luxury Hotel Management (Aurelle)

**Current actual condition**  
A Cloudflare Worker + React frontend + D1 product. The guest-facing site is polished: hero, booking flow, rooms/suites, dining, spa, experiences, offers, contact, and a style guide. The admin PMS route tree is present, and guest sessions are keyed to reference + email with saved experiences in localStorage.

**Existing working modules (source-verified)**  
- Guest-facing site (multi-page)
- Booking flow (3-step with availability/pricing)
- Rooms/suites (listing, detail, gallery, lightbox)
- Dining (two restaurants, tasting menu, table reservation form)
- Spa (treatments, booking dialog)
- Experiences (winter/summer, save to trip)
- Offers (codes applied on booking page)
- My stays / guest portal (reference+email session)

**Incomplete modules**  
- Admin PMS: route tree present; runtime not verified here.
- D1 persistence: migrations present; apply/seeded data not verified here.
- Staff auth: admin auth model present; production completeness not verified here.
- Payments: checkout is reference generation; payment gateway status not verified here.

**Broken functionality**  
None verified broken. The guest experience is strong; the uncertainty is in backend/admin/runtime.

**Missing features**  
- Verified working admin PMS.
- Verified staff auth and guest session integrity.
- Verified payments if payment is part of the business.

**UI/UX improvements required**  
- Keep the premium hospitality direction.
- Verify admin PMS usability and guest session UX at runtime.

**Backend and database requirements**  
- Cloudflare D1 already exists with migrations.
- Raw D1 API is used; no ORM.

**Security requirements**  
- Session-cookie for admin; guest sessions keyed to reference + email.
- Production completeness of staff auth and guest session integrity should be verified.

**Testing requirements**  
- `tests/integration.mjs` exists and requires a running server + populated D1. Not executed in the audit session.
- Admin PMS workflow tests once runtime is available.

**Deployment requirements**  
- Cloudflare Workers + D1, as declared.
- `wrangler.jsonc` + `deploy.json` exist.

**Major technical blockers**  
- Runtime verification of D1 and admin PMS before completion claims.
- Payment gateway status, if payments matter.

**Implementation implication**  
This is a medium completion-and-verification product. The guest story is strong; the remaining work is backend/admin/persistence/payments verification and any completion those reveal.

---

### 1.6 Gym Management (GYM OS)

**Current actual condition**  
A monorepo: backend (Express + TypeScript), frontend (React 18 + Vite + Tailwind + React Router + TanStack Query + Recharts + React Hook Form/Zod), desktop (Electron), and shared. The backend is real and broad: `/api/v1` with many route modules including identity, resources, dashboard, members, leads, memberships, billing, attendance, scheduling, training, communications, integrations, organization, platform, portal, reports, uploads, webhooks. PostgreSQL with a PGlite fallback, migrations, and config are present.

**Existing working modules (source-verified)**  
- Members, memberships, plans/subscriptions, billing/invoices/payments (Razorpay architecture), attendance, scheduling/classes, training/workouts, leads, staff, platform/branch admin, member portal, reports/analytics
- Backend structure, config, error handling, rate limiting, webhook raw-body handling, audit logging hooks
- Dev auth guard: `localIdentityAllowed` test exists and passes

**Incomplete modules**  
- Production auth: fails closed until a real session/token verifier is wired. Dev uses `x-identity` header bypass with the `localIdentityAllowed` guard.
- Full module runtime: not verified in the audit session.

**Broken functionality**  
Production authentication is the critical broken/incomplete item. The app returns `AppError.unauthorized('Sign-in is not configured for this deployment')` in production until the verifier is wired.

**Missing features**  
- Production auth verifier.
- Verified module runtime after auth is fixed.
- Payments if charging members is part of the business.

**UI/UX improvements required**  
- Verify consistency and usability once runtime is available.
- Visual details were not inspected in the audit session.

**Backend and database requirements**  
- PostgreSQL/PGlite already exists.
- No ORM; raw SQL via `getDb()`.
- Migrations and config are present.

**Security requirements**  
- Production auth verifier is the critical security item.
- The dev bypass must not be relied on in production.
- The `localIdentityAllowed` guard is a good start and has a passing test.

**Testing requirements**  
- Typecheck passed in the audit session.
- The `localIdentityAllowed` guard test passed in the audit session.
- Full module runtime tests, integration tests, and production auth tests are needed once auth is fixed.

**Deployment requirements**  
- Node server + PostgreSQL + Electron desktop, as declared.
- `scripts/dev.mjs`, `scripts/start.mjs` exist.

**Major technical blockers**  
- Production auth is the critical blocker before any commercial use.
- Module runtime verification is the blocker to completion claims.

**Implementation implication**  
This is a medium-to-large product with a real backend and a critical auth gap. The auth gap is the first item; module runtime verification follows.

---

### 1.7 Restaurant Management (Restaurant OS)

**Current actual condition**  
A monorepo: backend (Express + TypeScript + Kysely), frontend (React + Vite), and packages. The backend has a large `/api/v1` router covering POS, orders, tables, reservations, kitchen, menus, recipes, inventory, suppliers, purchasing, taxes, expenses, customers, loyalty, staff, shifts, reports, organizations, branches, subscriptions, platform, notifications, approvals, users, delivery, printing, files, and public. PostgreSQL via Kysely with a bundled local PostgreSQL in development.

**Existing working modules (source-verified)**  
- POS, orders, tables, reservations, kitchen, menus, recipes, inventory, suppliers, purchasing, taxes, expenses, customers, loyalty, staff, shifts, reports, organizations, branches, subscriptions, platform, notifications, approvals, users, delivery, printing, files, public
- Express API, Kysely, broad router, auth middleware attached, rate limiting, helmet, cors, request-id

**Incomplete modules**  
- Production auth: incomplete per docs.
- Full module runtime: not verified in the audit session.

**Broken functionality**  
Production authentication is incomplete. Runtime is not verified.

**Missing features**  
- Production auth verifier.
- Verified POS/order/kitchen/inventory workflow.
- Payments if charging is part of the business.

**UI/UX improvements required**  
- Verify POS/kitchen UX under operational timing assumptions once runtime is available.
- Visual details were not inspected in the audit session.

**Backend and database requirements**  
- PostgreSQL via Kysely already exists.
- Bundled local PostgreSQL in development.
- Scripts: `db:start`, `db:migrate`, `db:seed`.

**Security requirements**  
- Production auth is the critical security item.
- Dev bypass `ESENZIAT_DEV_SESSION_BYPASS` must not be relied on in production.

**Testing requirements**  
- Vitest across the workspace per docs. Not executed in the audit session.
- Runtime verification of POS/orders/kitchen/inventory is needed.

**Deployment requirements**  
- pnpm workspace scripts.
- Node server + PostgreSQL for production.

**Major technical blockers**  
- Production auth is the critical blocker.
- Runtime verification is the blocker to completion claims.
- pnpm install was not executed in the audit session, so even the install path is not verified.

**Implementation implication**  
This is a large completion-and-verification product with a broad backend and a critical auth gap. Auth first, then runtime verification and module completion.

---

### 1.8 Event & Venue Management OS

**Current actual condition**  
A monorepo: backend (Express + TypeScript + Prisma), frontend (React + Vite + Tailwind), with a large design-system and services layer. The backend has a broad `/api` route tree: auth, bookings, catalog, clients, dashboard, documents, events, finance (expenses/helpers/invoices/payments/routes), notifications, operations, organization, reports, schedules, tasks, team, vendors, venues. CSRF + cookie auth + rate limiting are present.

**Existing working modules (source-verified)**  
- Clients, venues, events, bookings, vendors, services/packages, invoices/payments/expenses, tasks/schedules, documents, notifications, team, dashboard/reports
- Auth/permissions: strong session/role/permission model present
- Database: Prisma schema over PostgreSQL present

**Incomplete modules**  
- Runtime of all modules: not verified in the audit session.
- Whether every module is fully wired and whether finance/bookings/invoices are complete workflows is not verified.

**Broken functionality**  
None verified broken. The source posture is strong.

**Missing features**  
- Any module-level completion that runtime verification reveals.
- Verified booking/invoice workflow UX at runtime.

**UI/UX improvements required**  
- Keep the design system and component consistency.
- Verify booking/invoice UX at runtime.

**Backend and database requirements**  
- PostgreSQL via Prisma already exists.
- Prisma schema is present.

**Security requirements**  
- Strong source posture: hashed session tokens, session expiry/delete, membership resolution per request, role/permission checks, CSRF, rate limiting, helmet, audit logs.
- This is the strongest verified Node security model in the audit.

**Testing requirements**  
- `backend/tests/api.test.ts`, `frontend/tests/`, and `playwright.config.ts` exist. Not executed in the audit session.
- API and e2e tests should be run once the environment is ready.

**Deployment requirements**  
- Node server + PostgreSQL for production.
- `backend/package.json` scripts exist.

**Major technical blockers**  
- Runtime verification is the main blocker to completion claims.
- Prisma client generation and migration apply are not verified in the audit.

**Implementation implication**  
This is a medium completion-and-verification product with the strongest verified Node security foundation. The main work is runtime verification and module completion.

---

### 1.9 Inventory Management (Retail & Inventory OS)

**Current actual condition**  
An Express API + React frontend + SQLite (via `node:sqlite`) product. The backend has a large router set: products, movements, suppliers, categories, purchases, sales, dashboard, reports, activity, batches, warehouses, customers, returns, gst, expenses, settings, organization, manufacturing, automation, auth, ecosystem, enterprise. Session middleware protects business routes.

**Existing working modules (source-verified)**  
- Products/variants, categories, suppliers, warehouses, batches, movements, purchases, sales, customers/invoices/payments, returns/debit notes, expenses/GST, automation, reports/dashboard
- SQLite schema/seed and session token table present
- Express API with session middleware

**Incomplete modules**  
- Login UX: missing. The API rejects unauthenticated requests, but there is no login screen in the frontend.
- Session must be created out of band or via `ALLOW_LOCAL_DEV_SESSION` on loopback.
- Full runtime: not verified in the audit session.

**Broken functionality**  
No login UX is the main incomplete item. The API is protected but there is no frontend way to authenticate.

**Missing features**  
- Login screen and session creation UX.
- Verified runtime of all modules.
- GST/enterprise feature completion if those matter.
- Backup/recovery process should be explicit.

**UI/UX improvements required**  
- Add login UX.
- Verify stock/movement UX for daily speed once runtime is available.

**Backend and database requirements**  
- SQLite via `node:sqlite` already exists.
- Schema/seed and session token table are present.

**Security requirements**  
- Bearer-session with hashed session tokens is present.
- No login UX means sessions are created out of band or via dev bypass.
- Production should use proper login UX and not rely on dev bypass.

**Testing requirements**  
- `tests/run-api-tests.mjs` and `frontend/src/lib/chart-utils.test.ts` exist. Not executed in the audit session.
- API tests should be run once the environment is ready.

**Deployment requirements**  
- Node server + SQLite for production.
- `npm run dev` starts API + Vite concurrently.

**Major technical blockers**  
- Login UX is the main blocker to usable authentication.
- Runtime verification is the blocker to completion claims.

**Implementation implication**  
This is a medium completion-and-verification product. The backend is real; the main work is login UX, runtime verification, and any module completion that runtime reveals.

---

### 1.10 Revenue CRM (Revenue OS)

**Current actual condition**  
A Cloudflare Worker (Hono) + React frontend + D1 + optional R2 product. The source posture is the strongest of the Cloudflare products: Freebuff OIDC auth, CSRF, rate limiting, payload protection, D1 migrations, versioned schema, strong tenant isolation with `owner_sub` scoping, and a large route tree: workspace, leads, contacts, companies, deals, tasks, activities, sales, team, system, reports, files, ai. Documentation is extensive.

**Existing working modules (source-verified)**  
- Lead-to-cash lifecycle, pipeline/Kanban, CPQ quotations, sales orders, invoicing, multi-tranche payments, AI assistant (dual-mode), automation rules, audit logs, notifications, team members, sales targets
- Auth/tenant isolation: Freebuff OIDC + `owner_sub` scoping present
- Database: D1 migrations present

**Incomplete modules**  
- Runtime/workflow verification: not executed in the audit session.
- Whether all modules are complete is not verified.

**Broken functionality**  
None verified broken. The source posture is strong.

**Missing features**  
- Any module-level completion that runtime verification reveals.
- Platform setup for real testing if that is needed.

**UI/UX improvements required**  
- Keep the dark high-density CRM direction.
- Verify module completeness and AI UX at runtime.

**Backend and database requirements**  
- Cloudflare D1 with versioned migrations already exists.
- Raw D1 + migration runner is used.

**Security requirements**  
- Strong source posture: Freebuff OIDC, tenant isolation per query, CSRF, fail-closed when auth is absent, localhost dev fallback.
- This is the strongest verified tenant-isolation posture in the audit.

**Testing requirements**  
- `tests/unit.test.ts`, `tests/security.test.ts`, `tests/integration.test.ts`, and `tests/browser-e2e.mjs` (Playwright) exist. README claims 17 tests and 22 browser actions. Not executed in the audit session.

**Deployment requirements**  
- Cloudflare Workers + D1, as declared.
- `wrangler` + Vite + `@cloudflare/vite-plugin` exist.

**Major technical blockers**  
- Platform setup for real testing if that is required.
- Runtime verification is the blocker to completion claims.

**Implementation implication**  
This is a medium completion-and-verification product with the strongest Cloudflare foundation. The main work is platform setup (if needed), runtime verification, and module completion.

---

### 1.11 Workforce HRM + PM (Workforce OS)

**Current actual condition**  
A monorepo: backend (Express + TypeScript), frontend (React 18 + Vite 5 + Tailwind 3 + React Router 6 + Zustand), and shared. The backend has a large `/api/v1` surface: authentication, departments, employees, attendance, leaves, payroll, recruitment, projects, tasks, timesheets, approvals, notifications, chat (WebSocket), ai, reports. PostgreSQL when `DATABASE_URL` is set, otherwise a durable single-writer JSON file store.

**Existing working modules (source-verified)**  
- Employees/departments, attendance, leaves, payroll (Indian payroll calculation), recruitment (jobs/candidates), projects, tasks/Kanban, timesheets, approvals/notifications, chat (WebSocket), AI skeleton, activity log
- Auth/RBAC: JWT + RBAC present
- Persistence: JSON hydration or PostgreSQL present

**Incomplete modules**  
- Runtime boot: not verified in the audit session.
- PostgreSQL vs JSON fallback usage is not verified.
- Whether statutory payroll is accurate enough for production is not verified.

**Broken functionality**  
None verified broken. The backend is broad.

**Missing features**  
- Verified runtime of all modules.
- Production persistence decision (PostgreSQL should be the primary path; JSON fallback is dev-oriented).
- Payroll accuracy review if payroll is for real use.

**UI/UX improvements required**  
- Verify dashboard/reporting UX and payroll UX clarity once runtime is available.
- Visual details were not inspected in the audit session.

**Backend and database requirements**  
- PostgreSQL when `DATABASE_URL` is set; JSON file store otherwise.
- No ORM; direct JSON-file or PostgreSQL access.

**Security requirements**  
- Bearer-jwt and RBAC are present.
- Demo credentials are shipped in the README; these should be removed/replaced for production guidance.
- Tenant isolation in JSON mode is present.

**Testing requirements**  
- `npm run test` for server; README says 12 tests pass (payroll, RBAC, tenant isolation, backend workflows). Not executed in the audit session.

**Deployment requirements**  
- Node server + PostgreSQL for production.
- Workspace scripts exist.

**Major technical blockers**  
- Runtime verification is the blocker to completion claims.
- PostgreSQL-vs-JSON decision and payroll accuracy review are the main product-quality questions.

**Implementation implication**  
This is a medium-to-large completion-and-verification product. The backend is broad; the main work is runtime verification, persistence hardening, and payroll accuracy review.

---

## 2. Consolidated implementation matrix

| Project | Current condition | Required work | Complexity | Estimated prompts | Dependencies | Recommended order |
|---|---|---|---|---|---|---|
| Team Management | Polished marketing site + form acknowledgement; no persistence; goal undefined | Define goal; if lead-capture portal, add DB + persistence; if employee app, substantial new build | SMALL (portal) / LARGE (employee app) | 1 (portal) / 5+ (employee app) | Goal decision | After goal is decided |
| Infrastructure OS | Large local-first platform; strong module set; login-free; PGlite fallback | Decide SaaS target; if SaaS, add auth/access; if local-first, CAD/3D/AI enhancements | LARGE (SaaS) / MEDIUM (enhancements) | 4+ (SaaS) / 3+ (enhancements) | Direction decision | Local-first work now; SaaS only if chosen |
| Shopping Web | Polished static storefront; no backend; no commerce | Define commerce goal; if commerce, build backend + orders + payments + admin | SMALL (prototype polish) / LARGE (commerce) | 1 (polish) / 6+ (commerce) | Commerce goal decision; payment provider; DB | After goal decided; large if pursued |
| School Management | Large backend; session auth; RLS; many modules; runtime unverified | Verify runtime; harden production auth; verify tenant scoping | MEDIUM / LARGE | 3–5 | PostgreSQL/PGlite; migrations; seed | Early verification batch |
| Luxury Hotel | Polished guest UX; admin PMS route tree; D1; runtime unverified | Verify D1 + admin PMS; verify staff auth/guest sessions; verify payments if needed | MEDIUM | 2–4 | D1 runtime; admin UX verification | Medium development batch |
| Gym Management | Real backend; broad modules; dev auth bypass; production fails closed | Production auth verifier; then module runtime verification | CRITICAL (auth) / MEDIUM (modules) | 3–5 (auth) + 3–5 (modules) | Auth decision; PostgreSQL/PGlite | First critical batch |
| Restaurant Management | Broad v1 router; Kysely; prod auth incomplete; runtime unverified | Production auth verifier; then runtime verification + module completion | CRITICAL (auth) / LARGE (runtime) | 3–5 (auth) + 4–6 (runtime) | Auth decision; pnpm install; PostgreSQL | First critical batch |
| Event & Venue | Strong source; Prisma; hashed sessions; broad routes; runtime unverified | Runtime verification; module completion; UX verification | MEDIUM | 3–5 | PostgreSQL; Prisma generation; install | Early verification batch |
| Inventory Management | Real SQLite backend; large router; no login UX; runtime unverified | Login UX; runtime verification; module completion | MEDIUM | 2–4 | SQLite; session model; install | Medium development batch |
| Revenue CRM | Strong Cloudflare product; Freebuff auth; D1; tenant isolation; runtime unverified | Platform setup if needed; runtime verification; module completion | MEDIUM | 2–4 | Platform setup; Freebuff auth config; install | Early verification batch |
| Workforce HRM+PM | Broad backend; JWT/RBAC; JSON/PostgreSQL; runtime unverified | Runtime verification; persistence hardening; payroll accuracy review; demo cred cleanup | MEDIUM / LARGE | 3–5 | PostgreSQL or JSON decision; install; test | Medium development batch |

**Complexity classification recap**

- CRITICAL / FOUNDATIONAL: Gym production auth, Restaurant production auth
- LARGE: Shopping Web commerce, Infrastructure OS SaaS path, School runtime verification, Restaurant runtime verification, Workforce persistence/payroll hardening
- MEDIUM: Luxury Hotel verification, Event & Venue verification, Inventory login + verification, Revenue CRM verification, Gym module verification, Workforce runtime verification, School hardening, Team Management portal persistence
- SMALL: Workforce demo credential cleanup, documentation normalization, Shopping Web storefront polish, targeted small UI fixes, tiny workflow additions into working modules

**Prompt estimate caveats**

- Estimates are planning estimates, not guarantees.
- One prompt does not mean one file change; it means one coherent implementation prompt with a clear boundary.
- Multi-prompt work should be split at natural implementation boundaries: auth model → middleware → route protection → config → tests; or install → database → dev boot → key workflows → build/typecheck.

---

## 3. Batch A — Quick wins

These are projects or modules that can be substantially improved with one consolidated prompt each, with clear acceptance criteria.

### A1. Workforce demo credential cleanup (`AUTH-W-01`)

**What it is**  
Remove or replace the demo credentials shipped in the Workforce README so production guidance is not misleading.

**Exact modules to modify**  
- Workforce README / production guidance text.

**Existing functionality to preserve**  
- Everything else in the Workforce product. This is a documentation/Guidance change only.

**Required new functionality**  
- Clear production guidance that does not rely on hard-coded demo credentials, or explicitly label demo credentials as development-only with a warning.

**UI/UX expectations**  
- None. This is documentation/Guidance.

**Backend changes**  
- None, unless the cleanup also adjusts how demo/login is described in code comments or config.

**Database changes**  
- None.

**Security requirements**  
- Do not introduce new credentials into the repo.
- If demo credentials remain for development, label them clearly as development-only and not for production.

**Integration requirements**  
- None.

**Testing and acceptance criteria**  
- README no longer presents hard-coded production credentials as the normal way to use the product.
- If development credentials remain, they are clearly scoped to development.

**Prompt count**  
One prompt.

---

### A2. Documentation normalization for weaker products (`DOC-01`, batched)

**What it is**  
Bring the weakest documentation up to a usable baseline so each product can be run and maintained by a team.

**Exact modules to modify**  
- Target the weaker or missing documentation identified in the audit: Restaurant README, Inventory README, Team Management architecture clarification, Workforce README expansion, and any other thin docs.

**Existing functionality to preserve**  
- All application code. This batch is documentation only.

**Required new functionality**  
- For each targeted product: a usable README covering what the product is, how to install/run it, how to connect its database, how auth works (or does not), and what is known to be incomplete.
- Preserve existing strong docs where they already exist (Infrastructure OS, Revenue CRM, Luxury Hotel, School, Gym).

**UI/UX expectations**  
- None.

**Backend changes**  
- None.

**Database changes**  
- None.

**Security requirements**  
- Do not write secrets, keys, or credentials into documentation.

**Integration requirements**  
- None.

**Testing and acceptance criteria**  
- Each targeted product has a readable README that answers: what is it, how do I run it, what database does it need, how does auth work, what is incomplete.
- Strong existing docs are not degraded.

**Prompt count**  
This can be done as one consolidated documentation prompt covering multiple products, or as one prompt per product if the products are too different to combine cleanly. The audit suggests grouping the weaker products together is reasonable, but do not force unrelated products into one prompt if the docs would become incoherent. One prompt for the set is acceptable if the set is small and the docs are each short.

---

### A3. Shopping Web storefront polish (`DES-SH-01`)

**What it is**  
Targeted UI improvements to the existing polished storefront, only if a concrete polish need is identified.

**Exact modules to modify**  
- Shopping Web frontend storefront components/screens as needed.

**Existing functionality to preserve**  
- The existing storefront interactions, catalogue, search/filter/sort/pagination, wishlist, cart drawer, and checkout interaction.

**Required new functionality**  
- Only the specific polish items identified; do not add commerce here.

**UI/UX expectations**  
- Improve the storefront only where there is a concrete, identified issue. Do not redesign it to match other products.

**Backend changes**  
- None.

**Database changes**  
- None.

**Security requirements**  
- None beyond normal static-site hygiene.

**Integration requirements**  
- None.

**Testing and acceptance criteria**  
- The storefront still boots and shows the same core interactions.
- The specific polish items are addressed.

**Prompt count**  
One prompt, only if there is a concrete polish need. If there is no concrete polish need, this is not a required batch.

---

### A4. Small workflow additions into working modules

**What it is**  
Add a small, well-scoped workflow into a product that already has a working backend and database, when such a workflow is actually wanted.

**Exact modules to modify**  
- The specific product and module where the workflow is wanted.

**Existing functionality to preserve**  
- The existing working module and its existing workflows.

**Required new functionality**  
- The specific small workflow only.

**UI/UX expectations**  
- Fit the existing product's UI conventions.

**Backend changes**  
- Only the changes needed for the small workflow.

**Database changes**  
- Only the changes needed for the small workflow, in the product's existing database.

**Security requirements**  
- Follow the existing product's auth/validation patterns.

**Integration requirements**  
- None beyond the product's existing patterns.

**Testing and acceptance criteria**  
- The new workflow works end to end in the product's existing runtime.
- Existing workflows are not broken.

**Prompt count**  
One prompt per small workflow, provided the workflow is genuinely small and isolated.

---

## 4. Batch B — Medium development

These are projects requiring a few coordinated implementation prompts. They are not huge, but they are more than one coherent prompt each.

### B1. Workforce runtime verification and persistence hardening (`WF-01`, plus demo cleanup)

**What it is**  
Run the Workforce product, verify its broad backend, decide and solidify the PostgreSQL-vs-JSON path, clean up demo credentials, and review payroll accuracy.

**Modules to modify**  
- Workforce backend, frontend, and persistence layer as verification and hardening require.
- Workforce README/demo guidance as part of credential cleanup.

**Existing functionality to preserve**  
- The existing broad backend surface: employees/departments, attendance, leaves, payroll, recruitment, projects, tasks, timesheets, approvals, notifications, chat, AI skeleton, reports.
- JWT/RBAC auth.
- The persistence layer's ability to run in either mode.

**Required new functionality**  
- Verified runtime of the critical modules.
- A clear production persistence decision: PostgreSQL should be the primary path; the JSON fallback is dev-oriented.
- Payroll accuracy review if payroll is for real use.
- Demo credential cleanup.

**UI/UX expectations**  
- Verify dashboard/reporting UX and payroll UX clarity once runtime is available.

**Backend changes**  
- Whatever runtime verification and hardening reveal.
- Likely a production-ready persistence path and any fixes runtime reveals.

**Database changes**  
- PostgreSQL for production; the JSON fallback remains a dev convenience if kept.

**Security requirements**  
- Remove/replace demo credentials for production guidance.
- Keep JWT/RBAC and tenant isolation intact.

**Integration requirements**  
- None as part of this batch; integration comes later.

**Testing and acceptance criteria**  
- The product boots with its intended production persistence.
- Key workflows run end to end.
- Demo credentials are no longer presented as production guidance.
- Payroll behavior is reviewed and documented as accurate enough or not.

**Prompt count**  
A few coordinated prompts: install/environment → runtime verification → persistence hardening + payroll review → demo cleanup/docs. Do not try to do all of this in one prompt.

---

### B2. Inventory login UX and runtime verification (`AUTH-I-01`, `IN-01`)

**What it is**  
Add a login screen and session creation UX to Inventory, then verify the real SQLite backend and its modules end to end.

**Modules to modify**  
- Inventory frontend (login UX) and the session creation flow.
- Inventory backend/session model as needed to support the login UX.
- Any module fixes that runtime verification reveals.

**Existing functionality to preserve**  
- The real SQLite backend and its large router set.
- The bearer-session model with hashed session tokens.
- Session middleware protecting business routes.

**Required new functionality**  
- A login screen and a way to create sessions from the frontend.
- Verified runtime of the core inventory modules.

**UI/UX expectations**  
- Add login UX; verify stock/movement UX for daily speed.

**Backend changes**  
- Whatever is needed to support frontend login and session creation.
- Keep the existing session model intact.

**Database changes**  
- The existing SQLite database stays. Add only what the login UX and verification require.

**Security requirements**  
- Do not rely on the dev bypass for normal use.
- Keep bearer-session and hashed tokens.
- Follow the existing validation patterns.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- A user can log in from the frontend and reach protected routes.
- The core inventory modules run end to end.
- The dev bypass is not required for normal use.

**Prompt count**  
A few coordinated prompts: login UX + session creation → runtime verification → module completion.

---

### B3. Luxury Hotel admin PMS verification and auth verification (`HW-01`, `AUTH-L-01`)

**What it is**  
Verify the D1-backed admin PMS and staff auth/guest session integrity at runtime, and complete any admin workflows that are found incomplete.

**Modules to modify**  
- Luxury Hotel Worker, admin routes, D1-backed persistence, and admin UX as verification requires.

**Existing functionality to preserve**  
- The polished guest-facing site and booking flow.
- The admin route tree.
- D1 migrations.

**Required new functionality**  
- Verified working admin PMS.
- Verified staff auth and guest session integrity.
- Verified payments if payments matter.

**UI/UX expectations**  
- Keep the premium hospitality direction; verify admin PMS usability.

**Backend changes**  
- Whatever verification reveals about admin PMS completeness and auth.

**Database changes**  
- D1 stays. Apply migrations and seed as needed for verification.

**Security requirements**  
- Verify staff auth and guest session integrity for production.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- Admin PMS workflows run end to end.
- Staff auth and guest sessions are coherent in runtime.
- D1 migrations are applied and data is present.

**Prompt count**  
A few coordinated prompts: D1/runtime verification → admin PMS verification → auth/guest session verification → payments verification if needed.

---

### B4. Event & Venue runtime verification and module completion (`EV-01`, `DES-V-01`)

**What it is**  
Run Event & Venue, verify its strong source foundation end to end, and complete any modules that are found incomplete, especially bookings and finance.

**Modules to modify**  
- Event & Venue backend, frontend, Prisma schema, and modules as verification requires.

**Existing functionality to preserve**  
- The strong session/role/permission model.
- The Prisma schema.
- The broad route tree.

**Required new functionality**  
- Verified runtime across bookings, invoices/payments/expenses, clients, venues, events, vendors, tasks/schedules, documents, notifications.
- Any module completion that runtime reveals.

**UI/UX expectations**  
- Keep the design system and component consistency.
- Verify booking/invoice UX at runtime.

**Backend changes**  
- Whatever runtime verification reveals.

**Database changes**  
- PostgreSQL via Prisma stays. Generate the Prisma client and apply migrations as needed.

**Security requirements**  
- Keep the strong auth/permission model intact.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- The product boots with PostgreSQL and Prisma.
- Key workflows run end to end.
- API and e2e tests pass where they exist.

**Prompt count**  
A few coordinated prompts: install/DB/Prisma → dev boot → key workflow checks → build/typecheck → UX verification.

---

### B5. Revenue CRM runtime verification and module completion (`RV-01`)

**What it is**  
Run Revenue CRM, verify its strong Cloudflare foundation, and complete any modules that are found incomplete.

**Modules to modify**  
- Revenue CRM Worker, frontend, D1, and modules as verification requires.

**Existing functionality to preserve**  
- Freebuff OIDC auth and `owner_sub` scoping.
- CSRF, rate limiting, payload protection.
- D1 migrations and versioned schema.

**Required new functionality**  
- Verified runtime of leads/contacts/companies/deals/quotations/sales orders/invoices/payments/files/automation/reports/AI.
- Any module completion that runtime reveals.

**UI/UX expectations**  
- Keep the dark high-density CRM direction.
- Verify module completeness and AI UX at runtime.

**Backend changes**  
- Whatever runtime verification reveals.

**Database changes**  
- D1 stays. Apply migrations as needed.

**Security requirements**  
- Keep the strong tenant-isolation posture intact.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- The Worker/D1 runtime works for the critical paths.
- Key workflows run end to end.
- Unit/security/integration/browser tests pass where they exist.

**Prompt count**  
A few coordinated prompts: platform setup if needed → dev/build/test → key workflow checks → module completion.

---

### B6. School runtime verification and auth hardening (`SC-01`, `AUTH-S-01`)

**What it is**  
Run School, verify its large backend, harden production auth, and verify tenant scoping.

**Modules to modify**  
- School API, web, desktop, mobile, shared packages, and auth/tenant scoping as verification requires.

**Existing functionality to preserve**  
- The large module surface.
- Session-cookie auth with organization requirement.
- RLS migrations and RLS-aware repositories/services.

**Required new functionality**  
- Verified runtime of admissions, students/guardians, staff, attendance, timetable, exams/results, fees/payments, payroll, portals, reports.
- Verified production paths disable dev bypass.
- Verified per-route tenant scoping.

**UI/UX expectations**  
- Verify usability once runtime is available.
- The role switcher is a dev convenience, not a final UX.

**Backend changes**  
- Whatever verification reveals about auth hardening and tenant scoping.

**Database changes**  
- PostgreSQL/PGlite stays. Apply migrations and seed as needed.

**Security requirements**  
- Dev auth bypass must be disabled in production.
- Tenant scoping should be verified per route.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- The product boots with its intended database.
- Key workflows run end to end.
- Dev bypass is disabled in production paths.
- Tenant scoping is verified across routes.

**Prompt count**  
A few coordinated prompts: install/setup/DB → dev boot → key workflow checks → auth/tenant verification → build/typecheck.

---

## 5. Batch C — Major development

These are projects requiring multiple engineering stages. They are large enough that they should be broken into properly ordered implementation stages, not one giant prompt.

### C1. Gym production auth verifier (`AUTH-G-01`), followed by Gym module runtime verification (`GM-01`)

**What it is**  
First, wire a real session/token verifier for Gym production. Then verify the broad module surface end to end.

**Exact modules to modify**  
- Gym backend auth architecture, session/token model, middleware, route protection, config, and tests.
- After auth is fixed, Gym modules as runtime verification requires.

**Existing functionality to preserve**  
- The real Express API and its broad route modules.
- PostgreSQL/PGlite, migrations, config, error handling, rate limiting, webhook raw-body handling, audit logging hooks.
- The `localIdentityAllowed` guard and its passing test.

**Required new functionality**  
- A real production session/token verifier.
- Verified module runtime after auth is fixed: members, memberships, billing, attendance, scheduling, training, communications, leads, organization, platform, portal, reports, uploads, webhooks.

**UI/UX expectations**  
- Verify member portal and admin consistency once runtime is available.

**Backend changes**  
- The production auth verifier is the core backend change.
- Then whatever module runtime verification reveals.

**Database changes**  
- PostgreSQL/PGlite stays. Apply migrations/seed as needed for verification.

**Security requirements**  
- Production must not rely on the dev identity-header bypass.
- The auth verifier must fail closed appropriately when identity is absent.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- Production auth verifier is wired and tested.
- Dev bypass is not required in production.
- Key modules run end to end.
- The existing guard test continues to pass.

**Prompt count**  
Multiple prompts, ordered: auth architecture decision → backend identity model → middleware → route protection → config → tests → then module runtime verification in subsequent prompts. Do not combine the auth verifier and full module verification into one prompt.

---

### C2. Restaurant production auth verifier (`AUTH-R-01`), followed by Restaurant runtime verification (`RC-01`)

**What it is**  
First, complete Restaurant production authentication. Then verify the broad v1 router end to end.

**Exact modules to modify**  
- Restaurant backend auth architecture, session model, middleware, route protection, config, and tests.
- After auth is fixed, Restaurant modules as runtime verification requires.

**Existing functionality to preserve**  
- The broad v1 router: POS, orders, tables, reservations, kitchen, menus, recipes, inventory, suppliers, purchasing, taxes, expenses, customers, loyalty, staff, shifts, reports, organizations, branches, subscriptions, platform, notifications, approvals, users, delivery, printing, files, public.
- Express API, Kysely, broad router, auth middleware attached, rate limiting, helmet, cors, request-id.

**Required new functionality**  
- A complete production identity provider/verifier.
- Verified runtime of POS, orders, kitchen, inventory, purchasing, and other core modules.

**UI/UX expectations**  
- Verify POS/kitchen UX under operational timing assumptions once runtime is available.

**Backend changes**  
- The production auth verifier is the core backend change.
- Then whatever runtime verification reveals.

**Database changes**  
- PostgreSQL via Kysely stays. Start/migrate/seed as needed for verification.

**Security requirements**  
- Production auth must be complete.
- The dev bypass must not be relied on in production.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- Production auth is complete and tested.
- Dev bypass is not required in production.
- Key modules run end to end.
- pnpm install, DB start, migrate, dev, and test paths are verified.

**Prompt count**  
Multiple prompts, ordered: auth architecture decision → session model → middleware → route protection → config → tests → then runtime verification in subsequent prompts. Do not combine auth and full runtime verification into one prompt.

---

### C3. Shopping Web commerce backend (`COM-S-01`), if commerce is the goal

**What it is**  
If commerce is the real goal, build a backend with products/variants, cart, checkout, payments, orders, order management, admin, and customer accounts, then connect the existing storefront to it.

**Exact modules to modify**  
- A new backend for Shopping Web (or a deliberate choice to reuse/extend an existing backend).
- Database, products, cart, orders, payments, admin, customer accounts.
- The existing storefront's connection to the new backend.

**Existing functionality to preserve**  
- The existing polished storefront interactions: home, category orbit, product cards, product detail, search/filter/sort/pagination, wishlist, cart drawer, checkout interaction.
- The existing catalogue UX and showroom interaction.

**Required new functionality**  
- Backend with products/variants, cart, checkout, payments, orders, order management, admin, customer accounts.
- Real product data instead of generated demo data.
- Payment provider integration with webhook verification and order-state integrity.
- Connection from the storefront to the new backend.

**UI/UX expectations**  
- Keep the storefront direction; add a real checkout UX.
- Add admin UX for product/order management.

**Backend changes**  
- A new backend, or a deliberate decision to reuse an existing one.
- Products, cart, orders, payments, admin, customer accounts.

**Database changes**  
- A database for products, cart, orders, payments, admin, customer accounts.
- The choice of database/runtime must be intentional; this is a new backend.

**Security requirements**  
- Payment handling requires real provider integration, webhook verification, and order-state integrity.
- Customer accounts require a real auth model if they are part of the goal.

**Integration requirements**  
- The storefront must connect to the new backend.
- If Inventory or another product should share catalogue/stock, decide ownership before building.

**Testing and acceptance criteria**  
- The storefront connects to the backend and real catalogue/orders/payments work.
- Payment webhooks and order-state integrity are tested.
- Admin can manage products/orders.

**Prompt count**  
Multiple prompts, split by backend/core, orders, payments, admin, and storefront integration. This is a large build if commerce is the goal; do not attempt it in one prompt.

**Decision prerequisite**  
This batch is only entered if commerce is the real goal. If the goal is only a better storefront prototype, this batch is not needed.

---

### C4. Infrastructure OS SaaS path (`IW-01`), only if multi-user SaaS is the target

**What it is**  
If multi-user SaaS is the chosen target, add a real auth/access model, multi-user isolation, and deployment hardening to Infrastructure OS.

**Exact modules to modify**  
- Infrastructure OS auth/access model, middleware, route protection, config, and deployment.

**Existing functionality to preserve**  
- The large existing module surface.
- The resource engine, Gantt, CAD, 3D viewer, BOQ, procurement, inventory, site operations, quality/safety, finance, collaboration, exports, backup/restore, analytics, automation, search, AI skeleton.
- The local-first experience if it is still wanted.

**Required new functionality**  
- Real authentication/session if SaaS is the target.
- Multi-user isolation.
- Deployment hardening for shared use.

**UI/UX expectations**  
- Add identity/access UX if SaaS is the target.

**Backend changes**  
- Auth/access model and multi-user isolation.

**Database changes**  
- Production PostgreSQL for shared use, not PGlite.

**Security requirements**  
- Real auth/access control and tenant isolation for shared use.

**Integration requirements**  
- None as part of this batch.

**Testing and acceptance criteria**  
- The product supports multi-user SaaS securely.
- Local-first behavior is preserved if still wanted.

**Prompt count**  
Multiple prompts. Do not treat this as the default next step unless SaaS is the chosen target.

---

## 6. Batch D — Foundational and security work

This batch is work that must be completed before dependent functionality can be trusted.

### D1. Gym and Restaurant production auth

**Why this is foundational**  
Gym and Restaurant have real backends and incomplete production auth. Until the verifiers are complete, neither product should be considered production-ready, and any module completion or integration that depends on authenticated users is on shaky ground.

**What it covers**  
- Gym production auth verifier (`AUTH-G-01`)
- Restaurant production auth verifier (`AUTH-R-01`)

**Dependencies**  
- Auth architecture decisions for each product.
- Session/token models.
- Deployment config.

**Order**  
These are the first critical items for Gym and Restaurant. They are independent of each other and can be worked in parallel if the environments are isolated.

**Acceptance criteria**  
- Gym production no longer fails closed due to a missing verifier.
- Restaurant production auth is complete.
- Neither product relies on the dev bypass in production paths.

---

### D2. Cross-product dependency scans and runtime verification plan (`QA-01`, `QA-02`)

**Why this is foundational**  
Many products were not run in the audit. Before completion claims, each product should be verified, and dependency vulnerability scans should be run per product.

**What it covers**  
- Dependency vulnerability scans per product.
- Per-product build/typecheck/runtime checks before completion claims.

**Dependencies**  
- Install/runtime access for each product.
- Databases and platform setup where needed.

**Order**  
This work can be parallelized across products once their environments are ready. It is not a single batch in the sense of one prompt; it is a verification program that runs alongside the other batches.

**Acceptance criteria**  
- Each product that is claimed complete has been verified running.
- Dependency vulnerability scans have been run per product.

---

### D3. Direction decisions that gate large work

**Why this is foundational**  
Several large items are gated by decisions that must be made before building them:
- Shopping Web commerce goal.
- Team Management goal (lead-capture portal vs employee app).
- Infrastructure OS SaaS target.
- Which integrations, if any, to build first.

**What it covers**  
- Explicit decisions on the above.
- Documentation of the decisions so subsequent batches are not re-litigated.

**Dependencies**  
- None technical; these are product-direction decisions.

**Order**  
These decisions should be made before entering the corresponding large batches.

**Acceptance criteria**  
- Each gated decision is documented with its rationale.

---

## 7. Batch E — Long-term development

These are long-cycle items that should stay long-term until the core products are verified and complete.

### E1. Infrastructure OS CAD/3D completion (`DES-I-01`)

**What it is**  
Complete the CAD studio and 3D viewer: arcs, grouping, rotate handles, opening subtraction, IFC/DWG if required.

**Complexity**  
LARGE.

**Dependencies**  
- Modelling roadmap decisions.

**Order**  
Long-term. This is professional modelling environment work, not core operational completion for most products.

---

### E2. Selected cross-product integrations (`INT-01` through `INT-04` as chosen)

**What it is**  
Build the integrations that are worth the cost, after each participating product is coherent on its own.

**Candidate integrations**  
- Restaurant + Inventory stock contract.
- Shopping Web + commerce backend (part of C3 if pursued).
- CRM as a customer/company hub.
- Workforce + Team Management where applicable.
- Event & Venue + CRM.
- Luxury Hotel + Restaurant if both are hospitality offerings.

**Complexity**  
MEDIUM to LARGE depending on the integration.

**Dependencies**  
- `INT-01` (integration contracts review and selection).
- Participating product readiness.

**Order**  
After the participating products are verified and complete enough to integrate.

**Acceptance criteria**  
- Each integration has explicit ownership, contracts, and tenant-isolation boundaries.
- Read contracts are built before write contracts.
- No central shared database is created just to make integration easier.

---

### E3. Advanced AI streaming/tooling across products

**What it is**  
Richer AI assistant behavior where it matters.

**Complexity**  
MEDIUM to LARGE depending on the product.

**Dependencies**  
- Core product completion first.

**Order**  
Long-term enhancement work.

---

## 8. Implementation batch summary

| Batch | Contents | Complexity mix | Prompt estimate (planning) | When to enter |
|---|---|---|---|---|
| A — Quick Wins | Workforce demo cleanup; documentation normalization; Shopping Web polish (if needed); small workflow additions | SMALL | 1 prompt each; documentation can be one consolidated prompt for the weaker set | Anytime; these are low-risk and do not block other work |
| B — Medium Development | Workforce verification + hardening; Inventory login + verification; Luxury Hotel admin/auth verification; Event & Venue verification; Revenue CRM verification; School verification + hardening | MEDIUM | 2–5 prompts per product; several can be parallelized across products | After environments are ready; before claiming those products complete |
| C — Major Development | Gym auth + module verification; Restaurant auth + runtime verification; Shopping Web commerce backend (if pursued); Infrastructure OS SaaS path (if chosen) | CRITICAL + LARGE | 3–5+ prompts per major item; each major item is split into ordered stages | After foundational decisions; auth items first for Gym/Restaurant; commerce only if the goal is commerce |
| D — Foundational and Security | Gym/Restaurant production auth; dependency scans + runtime verification program; direction decisions | CRITICAL + MEDIUM | Varies; auth items are multi-prompt; verification program is parallelized | First for auth; ongoing for verification |
| E — Long-term | Infrastructure OS CAD/3D; selected integrations; advanced AI | LARGE + MEDIUM | Long-cycle; not before core products are verified | After core products are verified and complete |

---

## 9. What this plan does not recommend

- It does not recommend rewriting all 11 products to one design system.
- It does not recommend merging all databases into one database.
- It does not recommend building Shopping Web commerce, Restaurant runtime, School runtime, and Gym auth all in one prompt.
- It does not recommend treating Infrastructure OS SaaS as the default next step unless it is the chosen target.
- It does not recommend building integrations before the participating products are coherent on their own.
- It does not recommend declaring any unverified product complete.

---

## 10. Acceptance criteria for the plan itself

This plan is itself a deliverable. It is sufficient when:

- All 11 products are analyzed for current condition, working modules, incomplete modules, broken functionality, missing features, UI/UX needs, backend/database needs, security needs, testing needs, deployment needs, and major blockers.
- Quick wins, medium development, major development, foundational/security work, and long-term work are each identified and separated.
- The consolidated matrix is internally consistent with the audit documents.
- The first implementation candidates are chosen with explicit rationale.
- Every batch has measurable acceptance criteria.
- No application source has been modified.

---

*End of implementation batch plan.*
