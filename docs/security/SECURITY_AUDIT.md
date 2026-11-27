# Security audit

Scope: the eight concerns identified before the restructure, plus a review of sessions,
password handling, authorization, CSRF/CORS, secrets and tenant isolation across all eleven
applications.

Status legend: **fixed** (code changed, behaviour fails closed), **mitigated** (risk removed
for production, development path remains by design), **open** (still incomplete, labelled as
such in the application docs).

## Fixes applied

### Inventory Management — fixed

| Issue | Before | After |
| --- | --- | --- |
| Unauthenticated API routes | Most routes reachable without a session | `backend/middleware/auth.js` enforces a session on every `/api/*` route except `/api/auth/*`; `backend/index.js` mounts auth routes before the global guard |
| Default administrator access | Fixed seeded admin with a known password | `ensureAdminAccount` requires `INVENTORY_ADMIN_PASSWORD` or generates a random password once and prints it; the legacy seeded admin row is rotated on boot |
| Fixed password salt | Shared salt for every hash | Per-user random salt with `scrypt`; legacy hashes are verified once and re-hashed on successful login |
| Weak session handling | Predictable/short-lived session values | 32-byte random tokens, stored hashed (`sha256`), per-session expiry (`INVENTORY_SESSION_TTL_DAYS`), revoked on logout |
| Missing tenant isolation | Single-tenant assumptions | Scope is explicit: no cross-tenant header is trusted; the session principal is the only source of identity |
| Development bypass | Silent fallback | Only an explicit `ALLOW_LOCAL_DEV_SESSION=1` **and** a loopback peer address yields a development principal; production ignores it |

### CRM (revenue-crm) — fixed

| Issue | Before | After |
| --- | --- | --- |
| Default-user fallback | Requests without an authenticated session were handled as `DEFAULT_USER` | `backend/src/auth.ts` returns `401` when no verified session exists |
| Tenant header override | `x-tenant-sub` header trusted | Header removed; tenant is derived from the verified session subject only |
| Freebuff auth integration | Static import could yield an unusable module | ESM dynamic `await import('@freebuff/auth')` with explicit failure when unconfigured |
| CSRF | Loose origin comparison | Same-origin comparison against the request origin with an explicit allowlist |

### Workforce HRM + PM — fixed

| Issue | Before | After |
| --- | --- | --- |
| Weak JWT fallback | Hardcoded default signing secret | `resolveSigningSecret`: explicit `JWT_SECRET` in production, ephemeral generated secret in development only; production boot fails without it |
| Unauthenticated migration endpoint | `migrate-from-crud` open | Requires a verified session **and** `ORGANIZATION.MANAGE`; uses `req.organizationId` instead of a client-supplied value |
| Permissive CORS | `*` | Allowlist from `APP_ORIGINS` |
| Seed credentials | Fixed admin account | `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD` required; no built-in default |
| JSON vs PostgreSQL mismatch | Silent dual persistence | Documented as a single-writer development fallback; PostgreSQL is used whenever `DATABASE_URL` is set |

### Gym Management — mitigated

| Issue | Before | After |
| --- | --- | --- |
| Identity header selected the user | `x-identity` trusted unconditionally, with a platform-admin fallback | `localIdentityAllowed`: header identity accepted only in development **and** from a loopback peer, with `ALLOW_LOCAL_IDENTITY=0` as an explicit opt-out; production refuses header identity and fails closed |
| `/me/list` debug endpoint | Public | Development-only |

### Restaurant Management — mitigated

| Issue | Before | After |
| --- | --- | --- |
| Development defaults in production | Dev secrets accepted in any environment | `packages/config/src/env.ts` throws at startup when a production environment contains development defaults or is missing required secrets |
| Exposed environment configuration | Full environment surfaced | Only explicitly public values are exposed to the client |

### Infrastructure OS — mitigated

| Issue | Before | After |
| --- | --- | --- |
| Login-free local workspace | Any peer could use the workspace unauthenticated | `backend/middleware/auth.ts` only grants the local workspace identity to loopback peers when `ALLOW_PUBLIC_EXPOSURE` is not set; any non-loopback request must authenticate |

### School Management — fixed

| Issue | Before | After |
| --- | --- | --- |
| Shared demo password | Constant `DEMO_PASSWORD` | `DEMO_SEED_PASSWORD` (required in production); the seed refuses to run with the demo value when `NODE_ENV=production` |

### Platform foundation — fixed

| Issue | Before | After |
| --- | --- | --- |
| Dev fallback secret in platform configuration | Hardcoded service-token secret | `resolveSigningSecret`-style resolution: explicit secret required outside development |
| Service-to-service authentication | None | HMAC-signed service tokens with issuer/audience/expiry and constant-time verification (`platform/identity`) |
| Gateway trust boundary | Forwarded headers trusted | `platform/security` enforces same-origin, validates CSRF tokens for mutations and sanitises inbound identity headers |

## Remaining security issues (open, by application)

| Application | Remaining issue | Impact |
| --- | --- | --- |
| restaurant-management | Production authentication is still incomplete: session verification exists but there is no production identity provider wired to it | **Not production-ready.** Development bypass is guarded, but a real deployment needs an identity provider. |
| gym-management | Identity is still header-based in development; no session/token verifier exists yet | **Not production-ready.** Production fails closed, so the API is unusable until a verifier is added. |
| infrastructure-os | Role preview uses the authenticated principal to render other roles; it does not grant permissions, but it is a UI-level convenience that must never be extended into a permission switch | Low; documented in the application docs |
| revenue-crm | Depends on Freebuff OIDC availability; without it every request is rejected | Safe by design (fails closed) but the application is unusable until configured |
| school-management, event-venue-management | Demo seed data includes known demo credentials in development | Development only; production seeding requires an explicit password |
| inventory-management | No frontend login screen yet; the API rejects unauthenticated requests, so the UI must be paired with an out-of-band session or the loopback development flag | Usability gap, not a security hole |
| All PostgreSQL applications | Row-level tenant isolation is enforced in queries; only school has RLS migrations | Requires per-application review before multi-tenant production use |

## Systemic properties confirmed

- No hardcoded production password, API key or signing secret remains in source.
- No silent administrator fallback: unauthenticated access yields `401`.
- No unauthenticated destructive endpoint: destructive routes require a verified principal
  with an explicit permission.
- Client-supplied identity and tenant headers are never trusted without a verified session.
- Password hashing uses `scrypt` (inventory) or `bcrypt` (gym, school, event, workforce).
- Session material is random, stored hashed where the application owns the store, and expires.
- Development authentication is separate from production and cannot activate in production.
- Validation fails the build if an application ships an un-ignored environment file:
  `tooling/validation/validate-env.mjs` (currently: 11/11 templates present, 2 git-ignored
  local files, 0 committed secret files).

## Verification performed

| Check | Result |
| --- | --- |
| Import resolution across all applications (post-fix) | passed — 1,117 files, 5,863 specifiers |
| Manifest/workspace validation | passed |
| Registry validation (incl. cycles, scopes, namespaces) | passed |
| Environment/secret-file validation | passed |
| Shared + platform TypeScript check | passed |
| Runtime behaviour of each auth flow | **not executed** — requires installing each application's dependencies and a running database |

Nothing in this document should be read as a penetration test. The fixes are code-level and
verified by typechecking and static validation; end-to-end authentication flows have not been
exercised in this phase.
