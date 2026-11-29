# ESSENZIAT DIGITAL — Security and Data Audit

*Do not expose secret values, passwords, API keys, or tokens in this document. This audit is based on source inspection and prior verification narratives, not on new credential handling.*

---

## 1. Authentication and session posture by product

| Product | Auth model (source) | Production readiness (audit view) |
|---|---|---|
| Team Management | none-public-forms | No users/persistence; auth is N/A today. |
| Infrastructure OS | login-free local workspace, loopback guard | Intentional; not for shared SaaS without change. |
| Shopping Web | none-storefront | Static; no auth. |
| School Management | session-cookie + org; dev bypass | Present; dev bypass must be off in production. |
| Luxury Hotel | session-cookie (admin) + guest ref/email session | Present; production completeness not verified here. |
| Gym Management | session architecture present; dev identity-header bypass | **Critical gap:** production fails closed until verifier wired. |
| Restaurant Management | session-cookie architecture present; dev bypass | **Critical gap:** production auth incomplete. |
| Event & Venue | session-cookie, hashed token, membership+role+permission | Strong source posture. |
| Inventory Management | bearer-session, hashed tokens | Present; no login UX yet. |
| Revenue CRM | Freebuff OIDC, fails closed | Strong source posture. |
| Workforce HRM+PM | bearer-jwt, RBAC | Present; demo creds shipped in README. |

### Most important security findings

1. **Gym and Restaurant have incomplete production authentication.**
   - Gym: dev uses `x-identity` header with `localIdentityAllowed` loopback check; production returns `AppError.unauthorized('Sign-in is not configured for this deployment')`.
   - Restaurant: production verifier incomplete per docs.
   - These are critical if either is deployed for real users without the verifier.

2. **Infrastructure OS is intentionally wide open on loopback.**
   - That is acceptable for its local-first purpose, but dangerous if exposed. The app refuses non-loopback binding unless `ALLOW_PUBLIC_HOST` is set, and warns about full-access risk.

3. **Demo/direct credentials exist in some products.**
   - School: demo seed password documented; dev mode uses role switcher.
   - Workforce: demo credentials in README.
   - Inventory: dev session bypass possible on loopback.
   - These are acceptable in development, but must be replaced/controlled before production.

4. **Revenue CRM and Event & Venue have the strongest verified auth/tenant posture in source.**
   - Revenue CRM: Freebuff OIDC, `owner_sub` scoping, CSRF, fail-closed.
   - Event & Venue: hashed sessions, membership resolution per request, role/permission middleware, CSRF, audit.

---

## 2. Input validation and request safety

- **Zod validation** is used in several Node products (School, Gym, Event & Venue, Restaurant, Workforce). This is good.
- **Express body limits** are set in several apps.
- **Helmet/CORS** present in most Node products.
- **CSRF** is explicitly present in Event & Venue and Revenue CRM; not uniformly present everywhere.
- **Rate limiting** is present in several products; configuration quality varies.

### Findings

- CSRF coverage is inconsistent across the portfolio.
- Some products rely on session/cookie auth, others on bearer tokens, others on Freebuff OIDC, and some on none. That is acceptable for separate products, but each product’s model must be internally consistent.

---

## 3. Data ownership and persistence

- **Product data is product-owned.** School, Gym, Restaurant, Event & Venue, Workforce, Infrastructure OS own PostgreSQL/PGlite data. Revenue CRM, Luxury Hotel, Inventory own SQLite/D1 data. Team Management and Shopping Web own nothing.
- **No evidence of a single merged database.** That is good.
- **Two fallback modes exist:** PGlite for School/Gym/Infrastructure OS; JSON file store for Workforce; bundled local PostgreSQL for Restaurant. These are development conveniences, not production equivalents.

### Findings

- Production deployments should use the real database target for each product, not the dev fallback.
- Inventory’s session tokens and data are in SQLite; this is fine for a small product, but backup/recovery process should be explicit.
- Workforce JSON fallback is single-writer and dev-oriented; production should use PostgreSQL.

---

## 4. Secret and credential handling

- **Never print secrets in reports.** This audit did not.
- Several products have external integrations that require credentials: Razorpay (Gym, School, Restaurant), SMTP (School, Gym, Restaurant, Infrastructure OS), SMS/WhatsApp (School, Gym, Restaurant), Freebuff (Revenue CRM), OpenAI/Gemini (Revenue CRM), OAuth (School).
- Credential status is product-specific and mostly “not configured unless provided”.

### Findings

- The platform’s auth/credential model must be used for secrets; do not put them in repo files or logs.
- Gym’s `APP_ENCRYPTION_KEY` is required in production; dev derives one. This is good.
- Revenue CRM hides AI keys from the client bundle by design.

---

## 5. Dependency and attack-surface notes

- Many products use Express + common middleware; this is a familiar, inspectable surface.
- Cloudflare Worker products use Hono and D1; their surface is different.
- Static products (Shopping Web, Team Management assets) have small server surface but should still avoid exposing secrets or untrusted third-party content without review.
- Dependency vulnerability scanning was **not executed** in this audit; it should be run per product before production claims.

---

## 6. Operational security gaps by product

| Product | Gap | Severity |
|---|---|---|
| Gym Management | No production auth verifier | High |
| Restaurant Management | No production auth verifier | High |
| School Management | Dev bypass must be disabled in production; tenant scoping not fully verified | Medium |
| Infrastructure OS | No auth; loopback-only by design; dangerous if exposed | Medium (context-dependent) |
| Inventory Management | No login UX | Medium |
| Workforce HRM+PM | Demo credentials shipped; JSON fallback is dev-oriented | Medium |
| Luxury Hotel | Production admin/guest auth completeness unverified | Medium |
| Team Management | No persistence/accounts | Low (by design) |
| Shopping Web | No backend/orders/payments | Low (by design) |
| Revenue CRM | Requires platform setup to test/auth | Medium (operational) |
| Event & Venue | Strong source posture; runtime not verified here | Low-Medium |

---

## 7. Recommended security order

1. Complete production auth for Gym and Restaurant before commercial deployment.
2. Confirm School dev-bypass and tenant scoping behavior in production paths.
3. Use real database targets and explicit backup/recovery for each product.
4. Run dependency vulnerability scans per product.
5. Remove/replace demo credentials before production.
6. Do not expose Infrastructure OS publicly without a real access model.
7. Keep secrets in platform secret stores, not in source, logs, or browser bundles.
