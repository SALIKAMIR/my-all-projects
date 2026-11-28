# Execution Status

> This file is the single source of truth for continuing this engineering programme across sessions.

Last updated: 2026-11-28
Maintainer: Principal Engineer (autonomous execution)

## Stage 0 — Repository control and baseline

Status: COMPLETE

Evidence:
- Repository root: C:/Users/musar/OneDrive/Desktop/my all projects
- Git branch: main
- Recent commits: the Restaurant authentication checkpoint from this batch; bc97f3c (phase-01: verify the six remaining products on isolated databases); gym nested repository 64048bc (phase-01: complete gym production authentication)
- Working tree: clean except for new docs/product-audit/ deliverables in this session
- Node: v24.16.0
- npm: 11.13.0
- Validation: 5/6 steps pass (products step currently fails because applications/.data has no manifest — not a real product, .data is runtime state)
- Inventory: written to tooling/inventory.json
- Ecosystem scripts: tooling/scripts/inventory.mjs, validate-all.mjs, dependency-management/analyze-dependencies.mjs
- Shared packages: 14
- Platform modules: 7 (integration, identity, api-gateway, event-system, configuration, security, products)
- Registry: platform/integration/registry.json (validated, acyclic)

## Product count confirmation

All 11 product directories confirmed:
1. team-management
2. infrastructure-os
3. shopping-web
4. school-management
5. luxury-hotel
6. gym-management
7. restaurant-management
8. event-venue-management
9. inventory-management
10. revenue-crm
11. workforce-hrm-pm

## Database ownership confirmed

- PostgreSQL: school-management, gym-management, restaurant-management, event-venue-management, workforce-hrm-pm
- PGlite: infrastructure-os
- Cloudflare D1: luxury-hotel, revenue-crm
- SQLite (node:sqlite): inventory-management
- None: team-management, shopping-web

## What was verified this session

### Stage 0 (re-confirmed)
- Repository tree, stems, working tree, recent commit context
- README ownership/direction model
- Tooling is installable and runs (inventory written, validation ran)
- Gym backend tests pass (11 tests, vitest run) — previously established, re-confirmed

### Stage 1 — Gym Management production authentication (COMPLETE)

Checkpoint: `64048bc phase-01: complete gym production authentication` (nested Gym repository, clean tree).
User-reported verification for the checkpoint: backend typecheck, 46/46 backend tests, frontend typecheck, 9/9 frontend tests, backend/frontend builds, migrations 001–007 on a fresh database and production-mode PGlite E2E all pass. The local run recorded below (38/38) is the earlier identity+auth suite; it is not a substitute for the reported full run.

Implementation summary:
- New migration `applications/gym-management/database/migrations/007_auth_production.sql`: sessions table (token_hash UNIQUE, user_id FK, expires_at, revoked_at, indexes on user_id/token_hash/expires_at)
- New service `backend/src/services/session.ts`: createSession/validateSession/revokeSession/revokeUserSessions/listUserSessions/cleanupExpiredSessions. Session tokens stored as SHA-256 hashes. Token returned in SessionPayload for cookie setting.
- New routes `backend/src/routes/auth.ts`: POST /login (password auth + session cookie), POST /logout (revoke + clear cookie), GET /me (session identity), GET /sessions (list active), DELETE /sessions/:id (revoke specific)
- Updated `backend/src/middleware/auth.ts`: session auth takes priority when configured; NO dev identity-header fallback when session auth is configured (removed the dev bypass that allowed localhost requests without a session to inherit the default user identity); production and development both require a valid session when configured
- Updated `backend/src/app.ts`: registers authRouter at /api/v1/auth before authMiddleware
- Updated `backend/src/config.ts`: added authSecret, isSessionAuthConfigured, sessionTtlSeconds (already existed, confirmed)
- Updated `config/env.example`: documented APP_AUTH_SECRET, AUTH_SESSION_TTL_SECONDS (already existed, confirmed)
- Updated `backend/package.json`: added @essenziat/authentication dependency
- Added `backend/test/auth.test.ts`: 27 tests covering login/logout/me/sessions/session storage/integration
- Added `backend/test/setup-env.ts`: vitest setup file that sets test env vars before test file imports (fixes config singleton timing issue)
- Updated `backend/vitest.config.ts`: added setupFiles pointing to setup-env.ts
- Updated `backend/src/lib/errors.ts`: added AppError.invalidCredentials() for 401/UNAUTHORIZED (invalid creds) vs AppError.unauthorized() for 401/UNAUTHENTICATED (no auth)
- Updated `backend/src/db/migrate.ts`: added optional migrationsDir parameter for test usage

Security verification:
- Production session auth issues httpOnly session cookie (esz.sid) on successful login
- Session tokens stored as SHA-256 hashes (not raw tokens) in the sessions table
- Unauthenticated requests to protected routes return 401 UNAUTHENTICATED
- Invalid/expired sessions return 401 UNAUTHENTICATED
- Development identity-header mechanism CANNOT bypass session auth when APP_AUTH_SECRET is configured (middleware throws 401 instead of falling back to default user)
- localIdentityAllowed guard still works for dev identity flow when session auth is NOT configured
- 38/38 tests pass: identity.test.ts (11 tests) + auth.test.ts (27 tests)
- Backend typecheck passes (tsc --noEmit exit 0)
- Backend build: tsup not installed (pre-existing toolchain gap, not a regression)

Files modified in this batch:
- applications/gym-management/database/migrations/007_auth_production.sql (new)
- applications/gym-management/backend/src/services/session.ts (new)
- applications/gym-management/backend/src/routes/auth.ts (new)
- applications/gym-management/backend/src/middleware/auth.ts (updated)
- applications/gym-management/backend/src/app.ts (updated)
- applications/gym-management/backend/src/config.ts (confirmed existing values)
- applications/gym-management/config/env.example (confirmed existing docs)
- applications/gym-management/backend/package.json (added dependency)
- applications/gym-management/backend/test/auth.test.ts (new)
- applications/gym-management/backend/test/setup-env.ts (new)
- applications/gym-management/backend/vitest.config.ts (updated)
- applications/gym-management/backend/src/lib/errors.ts (updated)
- applications/gym-management/backend/src/db/migrate.ts (updated)

### Stage 1 — Restaurant Management production authentication (COMPLETE)

Checkpoint commit: `phase-01: complete restaurant production authentication` on the repository root branch.

**Architecture discovered**
- React + Vite + TypeScript frontend (`frontend/`), Express + Kysely + `pg` backend (`backend/`), shared `packages/db` (schema, migrations, migrator) and `packages/config` (env/roles).
- Multi-tenant model: `tenants` → `organizations` → `branches`; `users` carries `tenant_id`, `organization_id`, `branch_id`, `role` slug and a flat permission model. There are no `roles`/`user_roles` tables, so permissions are derived server-side from the existing role slug.
- Existing roles include owner/administrator, manager, shift manager, cashier, receptionist/host, waiter, chef/kitchen manager/kitchen staff, inventory/procurement, finance/accounting and marketing/support.
- Existing migrations create only the platform/organization/branch/user/table/purchasing/tax tables; the business-table `bootstrap*Schema()` helpers were never registered as migrations.

**Findings before implementation**
- `auth-session.ts` accepted `x-identity` and client user headers in development and returned a placeholder 401 in production; there were no login/logout/me routes, no session table and no password verification for real credentials.
- `users` routes referenced columns/tables that did not exist (`name`, `password`, roles tables) and had no tenant scoping on some operations.
- The frontend had no authentication state, login screen, guarded routes, credential handling or logout.
- CORS rejected disallowed origins by throwing, which surfaced as HTTP 500 before CSRF could return 403.

**Authentication delivered (backend)**
- `auth/password.ts`: salted scrypt (`scrypt$N$r$p$salt$hash`), constant-time verification, malformed/legacy hash rejection, password-strength policy, timing equalization for unknown accounts.
- `auth/session.ts`: 32-byte random token, SHA-256 hash stored in `user_sessions.token_hash`, 7-day TTL, create/validate/revoke/list/cleanup; password change and deactivation revoke all sessions.
- `auth/cookies.ts`: `esz_rest_sid`, HttpOnly, SameSite=Lax, `Secure` in production, Max-Age aligned to the session TTL.
- `auth/rbac.ts` + `middlewares/authorization.ts`: backend permission gates for POS, orders, kitchen, tables/reservations, menu, inventory, purchasing, finance, reports, customers, staff, shifts, settings, delivery, approvals and files; role-assignment hierarchy blocks self-escalation.
- `middlewares/auth-session.ts`: real session lookup, public allowlist, production fail-closed; dev bypass only when `ESENZIAT_ENV=development` and explicitly enabled; identity headers ignored.
- `middlewares/csrf.ts`: Origin/Referer same-origin or allowlist check for cookie-authenticated unsafe requests (403). CORS now withholds headers instead of throwing, so CSRF remains the rejecting layer.
- `router/v1/auth/*`: `GET /auth/config`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`.
- Login rate limit configurable via `ESENZIAT_LOGIN_RATE_LIMIT_MAX` (default 10/minute/IP); invalid credentials return a generic 401.
- POS menu/checkout, order creation and users operations use tenant/organization/branch scoping (`resolveAuthorizedBranchId`); cross-tenant reads return 404/403.
- `backend/scripts/provision-admin.ts` + `db:provision-admin`: secure CLI provisioning only; no public admin-creation route, no default credentials, password read from `ESENZIAT_ADMIN_PASSWORD`, idempotent by default (requires `--update-password` to reset).
- Root `db:migrate` now resolves the migrator under `packages/db`, and migrations moved there so their `kysely` imports resolve in the pnpm workspace.

**Database**
- New additive migration `packages/db/migrations/00000000000006_auth_sessions.ts`: `user_sessions` (UUID id, user/tenant/organization/branch references, unique `token_hash`, timestamps, `expires_at`, `revoked_at`) with indexes supporting lookup, user/session listing and expiration.
- Existing migrations 0001–0005 moved unchanged from `database/migrations` to `packages/db/migrations`.
- Fresh isolated PostgreSQL 18.6 cluster on `127.0.0.1:55432`; database `esenziat_auth_test`; migrations executed `6`, failed `0`.

**Frontend delivered**
- `auth/session.ts` / `auth/navigation.ts`: auth state, route decisions and role-scoped navigation.
- `auth/api.ts`: credentialed fetch wrapper, session bootstrap and a 401 event that clears client auth state.
- `auth/AuthContext.tsx`, `pages/Login.tsx`: login form, session restoration on refresh, redirect unauthenticated users to `/login`, redirect authenticated users away from `/login`.
- `App.tsx`, `layouts/Layout.tsx`, `main.tsx`: guarded application shell, real user/role display, server-revocable logout, fetch installation. Visual identity preserved; no POS/kitchen/billing redesign.

**Verification evidence (this session)**
- Backend typecheck: PASS (`tsc --noEmit`).
- Backend tests: 22/22 PASS (`node --import tsx --test test/password.test.ts test/rbac.test.ts test/auth.integration.test.ts`). 12 real-HTTP integration tests plus 4 password and 6 RBAC unit tests.
- Integration runtime: real PostgreSQL, `NODE_ENV=production`, `ESENZIAT_ENV=production`, dev bypass disabled. Covers public health, fail-closed protected routes, ignored identity headers, invalid credentials, secure cookie flags (HttpOnly + Secure + SameSite=Lax), `/me` restoration, RBAC denials, self-role denial, cross-tenant 404, CSRF 403, logout revocation, session deletion, expired/invalid sessions and deactivation revocation.
- Frontend typecheck: PASS.
- Frontend tests: 9/9 PASS (session routing/permissions and role-aware navigation).
- Backend production build: PASS (`tsc`).
- Frontend production build: PASS (`tsc -b && vite build`, 59 modules, 299.17 kB JS / 25.27 kB CSS).
- Provisioning CLI: created `provision-owner@example.test` as active `organization_owner` with `scrypt$16384...` hash (126 chars, not plaintext); duplicate run without `--update-password` failed with exit code 1.
- HTTP E2E on running backend + Vite: owner login 200, `/me` 200 (`organization_owner`), users list 200, create cashier 201, cashier login 200, cashier `/me` 200 (`cashier`), cashier users list 403, mutation without Origin 403, cashier logout 204 → `/me` 401, owner logout 204 → `/me` 401, identity headers without a session 401. Dev cookie: `HttpOnly; SameSite=Lax` (Secure is only set in production and was verified by the integration suite).
- Browser E2E: NOT EXECUTED. The shared browser panel could not attach in this environment; the same journeys were verified over real HTTP with cookies, but the rendered login/redirect/refresh UI was not clicked through.

**Remaining limitations**
- Login rate limiting and session expiry cleanup are in-process; multi-instance deployment needs a shared store/scheduled cleanup.
- The business tables from the 15 `bootstrap*Schema()` helpers are still not created by migrations. Auth/users are fully exercised; POS/kitchen/billing/inventory endpoints were permission-gated and typechecked but not exercised end-to-end against those business tables.
- Session cookie is not `__Host-` prefixed; deployment relies on HTTPS + SameSite=Lax + Origin CSRF checks.
- No CSP or broader security-header review was performed in this batch.
- Existing local dev tooling expects `backend/.env.local` (absent) and the Vite marker resolver points outside the app; local E2E used explicit env overrides. This is pre-existing and unrelated to auth.

**Deployment requirements and rollback**
- Apply migrations 0001–0006 to the target PostgreSQL, set a strong `ESENZIAT_AUTH_SECRET` (at least 32 chars) and `ESENZIAT_DATABASE_URL`, serve behind HTTPS, set exact `ESENZIAT_ALLOWED_ORIGINS`, then provision the first owner with `pnpm db:provision-admin` and a strong `ESENZIAT_ADMIN_PASSWORD`.
- Rollback: revert the checkpoint commit. The additive `user_sessions` table may remain safely; deleting it or revoking rows invalidates all sessions. No production database or deployment was touched in this batch.

### Stage 1 — Event & Venue Management production authentication (COMPLETE)

Checkpoint: this batch (scoped Event & Venue + programme documentation). Source and runtime were inspected before changing anything. The product already had a strong foundation — Prisma-backed sessions, bcrypt hashing, SHA-256 session token storage, double-submit CSRF, seven-role RBAC, organization-scoped queries, login/register/reset pages and route guards — so this batch hardened the production edges rather than replacing the auth model.

**Source audit findings**
- No `x-identity`, dev-user or header-based identity bypass exists. Protected routes resolve a real session and active membership; supplied identity headers alone return 401.
- Session cookies are `HttpOnly; SameSite=Lax; Secure` in production; session tokens are random, stored only as SHA-256 hashes, expire server-side and are deleted on logout/password reset/membership suspension.
- Gaps found and fixed: production `APP_ORIGINS` silently fell back to localhost; CORS threw a 500 for disallowed origins; login/register did not enforce the origin allowlist; API responses were cacheable; unknown `/api/*` paths fell through to the SPA with HTTP 200; logout cookie clearing omitted the issuing attributes; unknown-email login skipped bcrypt; expired sessions were left in the table by `/auth/session`; reset tokens accumulated; a copied `.env` could seed demo credentials in production; the demo-credential shortcut was shipped in production builds; the frontend hardcoded the CSRF cookie name.

**Implementation**
- `backend/src/config/env.ts`: production requires explicit `APP_ORIGINS` (missing, empty or `*` fails startup), validates `SESSION_TTL_DAYS`, ignores `LOG_RESET_LINKS` in production and never enables demo seeding there.
- `backend/src/middleware/csrf.ts`: Origin/Referer allowlist for every unsafe request, including login (login CSRF), with 403 for hostile origins; the double-submit token is still required whenever a session cookie exists.
- `backend/src/app.ts`: `Cache-Control: no-store` on `/api`, explicit JSON 404 for unknown `/api/*` before the SPA fallback, and CORS withholds its grant instead of throwing.
- `backend/src/modules/auth/routes.ts`: constant-work bcrypt comparison for unknown emails; expired-session deletion and cookie clearing; issuing a new reset link invalidates earlier links, and all reset tokens are removed after a successful reset.
- `backend/src/modules/auth/service.ts`: session/CSRF cookies are cleared with matching path, SameSite, Secure and HttpOnly attributes.
- `database/prisma/seed.ts`: production never seeds the demo workspace, even when a copied `.env` still contains `SEED_DEMO_DATA=true`; the demo password is not logged in production.
- `frontend/src/services/api.ts`: CSRF token is captured in memory from session/login responses (no hardcoded cookie-name dependency) and API requests use `cache: 'no-store'`.
- `frontend/src/pages/auth/LoginPage.tsx`: demo-account shortcut is excluded from production bundles.
- `config/env.example`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`: production requirements and auth behaviour documented.

**Verification evidence (this session)**
- Fresh isolated PostgreSQL 18.6 cluster on `127.0.0.1:55432`; database `essenziat_event_auth_test`; schema and PostgreSQL constraints applied to an empty database. Event uses `prisma db push` + `apply-constraints.ts`; it has no versioned migration history (see limitations).
- Backend typecheck: PASS (`tsc --noEmit`).
- Backend tests: 19/19 PASS against the real PostgreSQL database and real Express app. Eight new production-auth checks cover identity-header rejection, Secure/HttpOnly/SameSite cookie flags, `no-store`, hostile-origin login and mutation, session expiry/cookie clearing, membership suspension, self-role denial and logout session deletion.
- Frontend typecheck: PASS; frontend tests: 11/11 PASS (2 new API transport tests for in-memory CSRF reuse and 401 events); frontend build: PASS.
- Backend production build: PASS. The production frontend bundle contains neither the demo email/password nor the demo shortcut.
- Production HTTP E2E: 31/31 PASS on the compiled server with `NODE_ENV=production`, the fresh database and `APP_ORIGINS=http://127.0.0.1:4401`. Covered register, login, session restoration, secure cookie flags, no-store, owner venue creation, missing-CSRF 403, hostile-origin mutation/login 403, forgot-password without reset-link exposure, identity headers 401, viewer invite/login/read with write and finance 403, self-role 400, logout revocation with subsequent 401, production SPA HTML and unknown `/api` JSON 404.
- Fail-closed checks: importing production config without `APP_ORIGINS` is rejected; production `db:seed` skipped and inserted 0 demo organizations.
- Browser E2E: NOT EXECUTED. No browser was clicked through; the production SPA HTML/asset response was verified over HTTP only.

**Remaining limitations**
- No versioned Prisma migrations. Production must establish and test a committed migration baseline before commercial use; this batch did not convert the project from `db push`.
- Password-reset email is now configured through Resend (follow-up below); live delivery still requires a real API key and a verified sending domain.
- Rate limiting and expired-session cleanup are in-process; multi-instance deployment needs shared storage and scheduled cleanup.
- Registration is open self-service and creates a new organization owner. Gate or disable it if invite-only onboarding is required.
- Helmet CSP remains disabled for the SPA; no broader CSP/header review was performed.
- No browser-level login/redirect/refresh test.

**Deployment requirements and rollback**
- Set `NODE_ENV=production`, `DATABASE_URL`, the exact `APP_ORIGINS` and `APP_PUBLIC_URL`, serve over HTTPS, apply the reviewed schema/migrations and constraints, then onboard the first owner through registration or a controlled provisioning process. Never rely on demo credentials. Configure Resend with `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and a verified `EMAIL_FROM`.
- Rollback: revert the checkpoint commit. Auth tables already existed in the Prisma schema; no destructive migration was added. No production database or deployment was touched in this batch.

### Follow-up — transactional email for password reset and invitations (COMPLETE)

Resend is the configured transactional email provider for password reset and team invitations. No live Resend account, API key or verified sending domain was available in this environment, so delivery is verified against mocked/local HTTP providers. External inbox delivery remains unverified.

**Implementation**
- `backend/src/config/env.ts`: adds `EMAIL_PROVIDER` (`resend`/`none`), `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_API_URL` (defaults to `https://api.resend.com`) and `APP_PUBLIC_URL`. Production rejects a missing key/sender, a non-HTTPS non-loopback API URL, and a public URL whose origin is not in `APP_ORIGINS`.
- `backend/src/utils/email.ts`: shared Resend HTTP transport with a 10-second timeout, HTML and plain-text password-reset and invitation templates, HTML escaping and explicit provider error handling. No SDK or new dependency was required.
- `backend/src/modules/auth/routes.ts`: reset links use `APP_PUBLIC_URL`; delivery starts after the generic 200 response so provider latency is not added to the request; a failed send deletes the unusable token; reset URLs/tokens are never logged when the provider is configured. New requests invalidate older links, and production without a provider creates no reset token.
- `backend/src/modules/team/routes.ts`: invitations are emailed after the membership transaction with the organization, inviter, role, sign-in URL and new-account temporary password. On success the API reports `inviteEmailSent: true` and withholds the password; on provider failure or no provider it reports `inviteEmailSent: false` and returns the one-time password fallback. Existing accounts receive an access notification without a new password.
- `frontend/src/pages/TeamPage.tsx` and `SettingsPage.tsx`: invitation and email-delivery copy reflects provider-backed delivery and the fallback, instead of claiming no provider exists. `config/env.example`, README, architecture and deployment docs updated.

**Verification evidence (this session)**
- Backend tests: 24/24 PASS, including a mocked-Resend password-reset flow (payload, emailed token, reset, old-password rejection, session revocation, reuse rejection, token cleanup), a provider-503 cleanup case, and three invitation cases: successful new-account delivery with the password withheld from the API response, provider-503 fallback returning a working temporary password, and existing-account notification without issuing another password.
- Frontend tests: 11/11 PASS; backend and frontend typechecks/builds PASS.
- Password-reset production HTTP E2E: 34/34 PASS on a compiled server with a local Resend mock (from the preceding batch). Its coverage includes provider payload/auth, reset-link origin, token invalidation, reset login checks, session revocation, reuse rejection and log hygiene.
- Invitation production HTTP E2E: not run separately; invitation transport and route behavior are covered by the backend integration suite with mocked Resend. No live provider request was made.
- Config fail-closed checks: `EMAIL_PROVIDER=resend` without `RESEND_API_KEY` is rejected; `APP_PUBLIC_URL` outside `APP_ORIGINS` is rejected.
- Live Resend delivery: NOT EXECUTED. No real API key, verified domain or external inbox was available.

**Remaining limitations**
- A real Resend account, verified sending domain and live inbox were not available; external delivery and bounce handling remain unverified. Set `RESEND_API_KEY` and a verified `EMAIL_FROM`, then test first with the Resend account owner's address.
- Invitations to existing accounts have no temporary-password fallback because no new password is issued; if delivery fails, the member is still added and the API reports `inviteEmailSent: false`.
- Email delivery runs in-process. Password reset is sent after the response; invitation delivery is awaited so the API can report success. A multi-instance deployment should move both to a durable queue if guaranteed delivery matters.
- No browser click-through was performed; the API flow and frontend build were verified, but the rendered forgot/reset pages were not clicked.

**Deployment requirements and rollback**
- Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` in the host secret store, `EMAIL_FROM` on a verified Resend domain, and `APP_PUBLIC_URL` matching an allowed origin. Leave `RESEND_API_URL` unset in production; keep `LOG_RESET_LINKS=false`.
- Verify real delivery for both a password reset and a new-account invitation before exposing self-service flows. Rollback by setting `EMAIL_PROVIDER=none` (password reset stops creating tokens and invitations use the temporary-password fallback) or reverting the checkpoint commit. No production email account, database or deployment was touched.

## What was NOT re-verified this session

- Application boots, migrations, runtime databases, screenshots and end-to-end tests for products other than Gym, Restaurant and Event & Venue
- Any production secrets, external accounts, paid services, deployments, or live Resend delivery
- Any application package installation
- Current runtime status of the remaining products referenced in the last commit message
- Restaurant frontend build (pre-existing TypeScript config issues: baseUrl removed in TS 5.x, missing vite/client types — not related to auth implementation); Event & Venue frontend build passed in this batch

## Immediate next action

Await the next product in the 11-product order (Inventory Management) for its Stage 1 authentication batch; do not start it in this turn. Event follow-ups: verify live Resend delivery for password reset and invitations with a real key and verified domain, add a committed Prisma migration baseline, move auth rate limiting/session cleanup and email delivery to shared/durable infrastructure, and add browser-level auth tests when a browser is available. Restaurant follow-ups remain: exercise POS/kitchen/billing/inventory E2E once their business tables exist, and add browser-level auth tests when a browser is available.

## Blockers

- Team-management and shopping-web have no persistence by design (registry: none engine)
- Team-management currently a lead-capture/portal (registry notes: "nothing is persisted yet")
- Restaurant Management authentication is implemented and verified; remaining gaps are the pre-existing business-table bootstrap and browser-level UI testing
- Event & Venue authentication is implemented and verified for production HTTP; remaining gaps are live Resend verification with a real key/domain, versioned Prisma migrations, shared rate limiting/session cleanup and browser-level UI testing
- Frontend typecheck/build has pre-existing TS config issues unrelated to backend auth
- auth/credentials for freebuff OIDC, payment providers, and cloudflare/D1 are not available here; do not fabricate them

## Rules of record

- Do not merge product databases
- Do not assume source presence = runtime behaviour
- Do not deploy, purchase, or send real customer/payment traffic without explicit authorization
- Preserve existing user data
- Preserve product identities
- No fake payment success
- No fake preview URLs
- One heavy build/test at a time
