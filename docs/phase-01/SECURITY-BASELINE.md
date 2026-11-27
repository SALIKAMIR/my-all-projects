# Security baseline

Scope of this pass: repository exposure, secret history, authentication and authorization
implementation, tenant isolation, session and password handling, CSRF/CORS, API surface,
service authentication, environment configuration, development bypasses, and the new product
registry pipeline.

This is a code-and-history review plus static validation. It is **not** a penetration test, and
no authentication flow was executed end to end in this phase (no application dependencies were
installed except where a build was verified).

## 1. Findings by severity

### SEC-01 — CRITICAL: proprietary source is in a PUBLIC repository

Evidence:

```
$ curl -o /dev/null -w "%{http_code}" https://api.github.com/repos/SALIKAMIR/my-all-projects
200
$ git remote -v
origin  https://github.com/SALIKAMIR/my-all-projects.git
```

The workspace repository is publicly readable without authentication. It contains the full
source of nine applications, the shared platform, infrastructure configuration and internal
documentation. The two nested repositories have public remotes as well.

Impact: business logic, schema, permission models, internal capability names and every
historical commit of those products are visible to anyone. Secret material was **not** found
(§2), so this is intellectual-property exposure, not immediate credential compromise.

Required action: restrict both the workspace and the two nested repositories to private, then
grant access only to the accounts and CI that need it. This was **not** changed here: repository
visibility is an ownership decision and the phase instructions forbid changing it without
authorisation.

### SEC-02 — HIGH: two products have no recoverable backup

`applications/gym-management` and `applications/school-management` are gitignored by the
workspace, and their own repositories still contain only the pre-restructure "Initial commit"
layout. Their current source is uncommitted. See `REPOSITORY-OWNERSHIP.md` §3 for the evidence
and the exact remedy. This is an availability/integrity risk rather than a confidentiality one.

### SEC-03 — MEDIUM: source synchronisation can stop silently

The `Essenziat Sync` scheduled task reported `Last Result: -1073741510` (terminated) and the
agent was not running when this phase began, while `git status` still looked clean. A stopped
agent produces no alarm, so "clean tree" can mean "not syncing". Remedy in
`CI-CD-ARCHITECTURE.md` §6 (heartbeat + staleness alert).

### SEC-04 — MEDIUM: production authentication is incomplete in two products

- `restaurant-management`: session verification exists but no production identity provider is
  wired. Development defaults are refused in production and the app fails closed.
- `gym-management`: identity is header-based in development only (loopback peer required);
  production refuses header identity, so the API is unusable until a verifier exists.

Both are documented in-product and repeated in the readiness matrix. They are blockers for
production, not vulnerabilities that grant access.

### SEC-05 — LOW: registry artefacts could leak internal structure if published unedited

`platform/products/registry.json` intentionally contains source paths, build commands and
health endpoints. The website must consume `platform/products/public-catalog.json`, which the
builder strips to public fields. The separation is enforced by generation, but any future use of
the internal file in a browser bundle must be rejected in review.

## 2. Controls verified in this pass

| Check | Method | Result |
| --- | --- | --- |
| Tracked environment files | `git ls-files` filter | **0** |
| Environment files ever added to history | `git log --all --diff-filter=A --name-only` | **0** |
| Tracked private keys / certificates | `git ls-files` (`.pem`, `.key`, `.p12`, `.pfx`) | **0** |
| Private-key blocks in history | `git log -S 'BEGIN RSA PRIVATE KEY'` | **0 commits** |
| Stripe live keys in history | `git log -S 'sk_live_'` | **0 commits** |
| AWS access key ids in history | `git log -S 'AKIA'` | **0 commits** |
| Committed secret files | `tooling/validation/validate-env.mjs` | **0**, 2 local files correctly ignored |
| Undocumented env vars | `validate-env.mjs` | reported per product (event-venue 8, gym 10) — documentation gap, not exposure |
| Manifest credential scan | `platform/products/build.mjs` | fails the build on key-shaped values |
| Product registry traversal | relative paths only, no external input | no injection surface |

Prior code-level fixes remain in place and were re-validated statically by the ecosystem suite
(imports, manifests, integration registry, environment, shared typecheck: **6/6 after this
phase's additions**). They are summarised in `docs/security/SECURITY_AUDIT.md` and not repeated
here: inventory session enforcement and per-user `scrypt` salts, CRM removal of the
`x-tenant-sub` fallback and default user, workforce JWT secret resolution and protected
migration endpoint, gym loopback-only identity, restaurant production config refusal,
infrastructure loopback-only workspace identity, school required seed password, and
HMAC service tokens with the gateway trust boundary.

## 3. Platform security primitives (implemented, not deployed)

| Primitive | Module | Behaviour |
| --- | --- | --- |
| Service identity | `platform/identity` | HMAC-signed token with issuer, audience, expiry; constant-time verification; rejects alg/claim mismatch |
| Origin and CSRF | `platform/security` | normalised same-origin comparison, HMAC CSRF token bound to a session id, security headers, proxy header sanitisation |
| Gateway trust | `platform/api-gateway` | resolves targets only from the validated registry; never trusts forwarded identity |
| Configuration | `platform/configuration` | zod-validated environment with explicit required values; no development default for secrets |

None of these is a running service; they are libraries with no production deployment. That is
stated deliberately: importing a token helper is not a security control until every caller uses
it, and no application calls another application yet.

## 4. Open risk register

| # | Risk | Severity | Owner decision needed |
| --- | --- | --- | --- |
| 1 | Public repository with proprietary source | Critical | Yes — restrict visibility |
| 2 | Two products unbacked by any commit | High | Yes — commit + push nested repos |
| 3 | Silent sync failure | Medium | No — implement heartbeat |
| 4 | No production identity provider for restaurant and gym | Medium | Yes — choose provider |
| 5 | Tenant isolation enforced in queries; only school has RLS migrations | Medium | Yes — per-product multi-tenant review |
| 6 | No dependency vulnerability scanning in CI | Medium | No — add `npm audit`/Dependabot |
| 7 | No rate limiting on public form endpoints (team-management) | Low | No |
| 8 | No CSP on the showcase page | Low | No — inline styles/scripts are deliberate for a single-file page |
| 9 | No LICENSE file in a public repository | Low | Yes — legal choice |
| 10 | `.env` values never rotated after exposure risk review | Informational | Only if you believe they were ever shared |

## 5. Rotation guidance

No exposed credential was found, so **no rotation is required by evidence**. If repository
visibility was ever private-only in intent, treat these as potentially disclosed and rotate:
database passwords in the two local `.env` files, `JWT_SECRET` for workforce, and any Cloudflare
API token used for D1 deployments. Rotation is not performed automatically.

## 6. What a future security phase must add

1. Authenticated, automated secret scanning in CI (gitleaks/trufflehog), not only pattern grep.
2. Dependency and container scanning with a failing threshold.
3. One identity provider behind `platform/identity` so gym/restaurant can authenticate in
   production instead of failing closed.
4. RLS or equivalent defence-in-depth for every multi-tenant PostgreSQL product.
5. Rate limiting and bot protection on public forms before the company website ships.
6. A threat model per product, and an executed auth-flow test suite per product.
