# ESSENZIAT DIGITAL — Master Ecosystem Audit

*Evidence-based audit of the current source tree. Claims are labelled VERIFIED, PARTIALLY VERIFIED, NOT VERIFIED or ASSUMED. This is an audit and planning artifact, not an implementation phase.*

## 1. Ecosystem shape

ESSENZIAT DIGITAL has 11 product directories under `applications/`. All 11 were located and inventoried. No project was found outside `applications/`.

The ecosystem is a **multi-runtime polyglot portfolio**, not a single platform:

- Cloudflare Workers + D1: Revenue CRM, Luxury Hotel, Team Management.
- Node/Express + PostgreSQL (or PGlite): Infrastructure OS, School Management, Gym Management, Restaurant Management, Event & Venue Management, Workforce HRM+PM.
- Node/Express + SQLite: Inventory Management.
- Static React + Three.js, no backend: Shopping Web.

This is the single most important ecosystem fact: **these products are not one system**. They use different runtimes, different databases, different auth models, and different deployment targets. Cross-product integration is currently declared, not implemented.

## 2. Headline condition

### Verified strengths

- Several products have real backend modules, real route trees, real database schemas, and some real tests.
- Event & Venue Management has the strongest verified security posture of the Node products: hashed sessions, membership resolution per request, role/permission middleware, CSRF, rate limiting, helmet, audited writes.
- Revenue CRM has the strongest verified tenant-isolation posture: every query binds `owner_sub` from a verified Freebuff session, CSRF is enforced, and it fails closed when auth is absent.
- Infrastructure OS is the most feature-complete single application in the tree: large module surface, real DB-backed records, real exports, real CAD/Gantt/3D viewer, and an AI assistant skeleton.
- Gym Management already has a first test for the `localIdentityAllowed` guard and a working vitest setup.
- Shopping Web is a polished static storefront demo, but it is honest about being a frontend prototype.

### Verified weaknesses

- **No product is currently verifiably production-ready end to end.**
- Several products cannot authenticate real users in production yet:
  - Gym Management: production fails closed; dev uses identity-header bypass.
  - Restaurant Management: production authentication incomplete.
  - Infrastructure OS: intentionally login-free; loopback-only unless explicitly opened.
  - Inventory Management: no login screen; session must be created out of band.
  - Team Management: no persistence and no accounts.
- Cross-product integration is **local-only everywhere**. Every `docs/README.md` that mentions integration status reports `local-only` (Inventory reports `partial`). Declared contracts exist; implemented cross-app calls do not.
- The two Cloudflare Worker products that depend on Freebuff auth/Sites (Revenue CRM, Luxury Hotel, Team Management) could not be tested without the platform being configured; their tests and deploys are therefore PARTIALLY VERIFIED at best.
- Several monorepos were not installable/run in this audit session because of missing dependency installs, missing database, or missing platform credentials. Their current condition is therefore based on source inspection, not runtime verification.

### The biggest risk

The biggest ecosystem risk is not a single bug. It is **production auth gaps across multiple operational products**. If an operational product is deployed without its production identity verifier, it either fails closed (good, but unusable) or trusts a development bypass/loopback assumption (bad). This blocks commercial use of Gym, Restaurant, and to a different degree School until the verifier is completed.

## 3. Product-by-product condition summary

### 1. Team Management — Prototype marketing/portal, no data

- **VERIFIED:** Worker entry, form validation, static frontend content, no database.
- **ASSUMED/UNVERIFIED:** test tree existence.
- **Missing:** persistence, real lead/demo capture, CRM connection, admin dashboard, user accounts.
- **Classification:** quick completion only if the goal is a lead-capture portal with a DB; otherwise it is a marketing site with a long feature wishlist.

### 2. Infrastructure OS — Most complete feature set, weakest auth model

- **VERIFIED:** large module surface, resource engine, Gantt, CAD, 3D viewer, BOQ, procurement, inventory, finance, site, quality, approvals, exports, backup/restore, AI skeleton, tests that passed in README.
- **VERIFIED (security):** loopback guard, permission checks, audit logs, encrypted AI keys.
- **ASSUMED/UNVERIFIED:** full per-route tenant scoping beyond what was inspected.
- **Missing:** real authentication/session, production multi-user isolation beyond loopback, AI streaming/tool execution, IFC/DWG/opening subtraction, CAD arcs/groups/rotate, full Playwright suite.
- **Classification:** large, with a long tail of professional modelling features. Auth is NOT the blocker for its current local-first purpose, but it is the blocker for any shared/multi-user SaaS use.

### 3. Shopping Web — Polished frontend prototype, no commerce

- **VERIFIED:** storefront UI, catalogue generation, search/filter/sort/pagination, cart drawer, wishlist, two-step checkout interaction.
- **VERIFIED (limitation):** no backend, no orders, no payments, no persistence.
- **Missing:** backend, product/variant real data, cart/order persistence, checkout, payments, order management, admin, inventory integration.
- **Classification:** large if the goal is a real commerce store; small/medium if the goal is only a better storefront prototype.

### 4. School Management — Large module surface, backend present, auth mostly there

- **VERIFIED:** real Express API, session auth model, PostgreSQL/PGlite, RLS migrations, large module list, seed data story.
- **ASSUMED/UNVERIFIED:** runtime boot, migrations applied, seed run, web build, test execution.
- **Missing/uncertain:** whether tenant isolation is consistently enforced everywhere, whether dev bypass is fully disabled in production paths, whether integrations are implemented.
- **Classification:** medium-to-large. A serious education product with a large existing base, but completion depends on verifying runtime and hardening auth/tenant scoping.

### 5. Luxury Hotel — Polished guest experience, admin PMS, D1 backend

- **VERIFIED:** rich guest-facing site, booking flow, rooms, dining, spa, experiences, admin routes, D1 migrations, Worker architecture.
- **ASSUMED/UNVERIFIED:** D1 migration apply, Worker build output path, integration test against populated D1.
- **Missing/uncertain:** whether the admin PMS is fully usable end to end, whether guest sessions and staff auth are complete for production, whether payments are real.
- **Classification:** medium. Strong UX story; completion depends on verifying backend/D1 and admin workflows.

### 6. Gym Management — Real backend and modules, production auth incomplete

- **VERIFIED:** real Express API, many route modules, PostgreSQL/PGlite, config, docs, first test for `localIdentityAllowed`, typecheck and test passing in this session.
- **VERIFIED (security gap):** production fails closed because the real session/token verifier is not wired; dev uses identity-header bypass.
- **ASSUMED/UNVERIFIED:** full runtime of every module.
- **Missing/uncertain:** production auth verifier, full module runtimes, desktop/Android packaging verification.
- **Classification:** medium-to-large. Backend is real; the production auth gap is the critical item before commercial use.

### 7. Restaurant Management — Broad v1 router, Kysely/PostgreSQL, prod auth incomplete

- **VERIFIED:** broad v1 router, Kysely, bundled local PostgreSQL, many modules.
- **ASSUMPTED/UNVERIFIED:** runtime boot, database, frontend build, tests (pnpm install not executed).
- **Missing/uncertain:** production auth verifier, whether POS/orders/kitchen/inventory/purchasing operate end to end.
- **Classification:** large. Broad module surface but not verified running, and production auth is incomplete.

### 8. Event & Venue Management — Strongest verified Node security model

- **VERIFIED:** Prisma schema, Express app with helmet/cors/cookie/CSRF/rate limit, hashed-session auth, membership+role+permission middleware, broad route tree, tests, Playwright config.
- **ASSUMED/UNVERIFIED:** runtime boot, Prisma client generation, migration apply, API tests, e2e tests.
- **Missing/uncertain:** whether every module is fully wired, whether finance/bookings/invoices are complete workflows.
- **Classification:** medium. Strong foundation; completion is mostly about verification and module completion, not architecture.

### 9. Inventory Management — Real SQLite backend, real modules, no login UX

- **VERIFIED:** real Express API, large router set, SQLite via node:sqlite, session-auth model, many modules.
- **ASSUMED/UNVERIFIED:** runtime boot, database, web build, API tests.
- **Missing/uncertain:** login screen, whether all modules are complete, whether GST/enterprise features are complete.
- **Classification:** medium. Backend is real; missing login UX and unverified runtime.

### 10. Revenue CRM — Most complete Cloudflare product in the tree

- **VERIFIED:** Hono Worker, Freebuff auth, CSRF, rate limiting, D1 migrations, versioned schema, strong tenant isolation, large route tree, rich documentation, test suite claimed.
- **ASSUMED/UNVERIFIED:** Wrangler/D1 runtime, integration test, browser e2e, build output.
- **Missing/uncertain:** Freebuff/Sites setup for real testing, whether all modules are complete.
- **Classification:** medium. Strong architecture; completion depends on platform setup and module verification.

### 11. Workforce HRM+PM — Full feature list, JSON-file fallback, demo creds

- **VERIFIED:** large /api/v1 surface, JWT auth, payroll calculation, recruitment, projects, tasks, timesheets, approvals, WebSocket chat, AI skeleton, persistence layer with hydration.
- **ASSUMED/UNVERIFIED:** runtime boot, PostgreSQL mode, tests.
- **Missing/uncertain:** whether PostgreSQL mode is the primary path in practice, whether the JSON fallback is still too prominent, whether statutory payroll is accurate enough for production.
- **Classification:** medium-to-large. Big feature set; completion depends on runtime verification, persistence hardening, and payroll accuracy review.

## 4. Cross-cutting findings

### Authentication and authorization are inconsistent

- Strong session models: Event & Venue, School, Revenue CRM.
- Incomplete production auth: Gym, Restaurant.
- Intentional no-auth (local-only): Infrastructure OS.
- No login UX in the frontend: Inventory.
- No persistence/accounts: Team Management.

### Databases are product-owned and different

- PostgreSQL/PGlite: Infrastructure OS, School, Gym, Restaurant, Event & Venue, Workforce.
- SQLite/D1: Revenue CRM, Luxury Hotel, Inventory.
- None: Team Management, Shopping Web.

That is acceptable. The rule should be **do not merge all databases**, but **do define integration contracts** where cross-product workflows make business sense.

### Integration is the largest greenfield hole

Every product declares integration capabilities. None has verified cross-application data flow. This is the biggest structural gap between “11 projects” and “11 products that can work together.”

### Documentation quality varies a lot

- Best: Infrastructure OS, Revenue CRM, Luxury Hotel, School, Gym.
- Weaker or missing: Team Management (good README, thin architecture), Shopping Web (honest but thin), Inventory (missing README), Restaurant (missing README), Workforce (README exists but shorter).

## 5. Recommendation shape

Do not treat this as one roadmap. Treat it as:

- **Critical/auth hardening:** Gym, Restaurant, and production auth verifier work where missing.
- **Verification-first:** For the large unverified products (School, Restaurant, Workforce, Inventory, Infrastructure OS modules), run them before declaring completion.
- **Integration later:** Build cross-product integrations only after each participating product is coherent on its own.
- **Design per product:** Each product needs its own visual strategy; there is no uniform UI anyway.

## 6. Uncertainties to resolve

- Whether `applications/team-management` has any test files at all.
- Whether the Cloudflare Worker products can be tested locally without platform setup.
- Whether School, Restaurant, Workforce, Inventory, and Event & Venue can boot with their databases in this environment.
- Whether Revenue CRM and Luxury Hotel builds produce the exact output paths their deploy configs expect.
- Whether School’s RLS + query scoping is consistent across all routes.

These should be closed by targeted runtime checks before major implementation work on the affected products.
