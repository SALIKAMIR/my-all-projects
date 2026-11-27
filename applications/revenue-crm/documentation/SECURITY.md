# ESSENZIAT REVENUE OS — Security Architecture & Multi-Tenant Audit

This document defines the security guarantees, threat model, tenant boundaries, and cryptographic controls implemented in ESSENZIAT REVENUE OS.

---

## 1. Multi-Tenant Isolation Guarantee

Every commercial tenant is identified by a unique subject identifier (`owner_sub`) resolved from cryptographically verified authentication tokens.

### Enforcement Rules:
1. **Zero Unscoped Queries**: No query in `src/worker/routes/*` accesses `companies`, `contacts`, `leads`, `deals`, `invoices`, `payments`, or `files` without binding `owner_sub = ?`.
2. **Composite Primary Indexing**: Multi-column indexes (`owner_sub`, `id`) ensure high performance while preventing cross-tenant leakage.
3. **Transaction Isolation**: Multi-step business operations (e.g. quote-to-order-to-invoice conversion) execute within atomic SQLite D1 batches or transactions where every participating entity must match the caller's `owner_sub`.

---

## 2. Cross-Site Request Forgery (CSRF) Defense

The application enforces a multi-layered defense against CSRF attacks:

1. **`Sec-Fetch-Site` Middleware**:
   The worker intercepts all mutating HTTP verbs (`POST`, `PUT`, `PATCH`, `DELETE`):
   - Requests with `Sec-Fetch-Site: cross-site` are immediately rejected with `403 Forbidden`.
   - Permitted values: `same-origin`, `same-site`, or `none` (for non-browser clients).
2. **Origin & Referer Validation**:
   In environments where `Sec-Fetch-Site` is omitted, the `Origin` header is strictly validated against the application's configured `APP_ORIGIN`.
3. **Credential Scoping**:
   Browser fetch requests use `credentials: 'same-origin'`, preventing ambient session transmission across unauthorized origins.

---

## 3. Rate Limiting Architecture & Boundaries

The platform provides advisory in-memory sliding-window rate limiting on sensitive endpoints:

- **Limiters**:
  - Global API: 120 requests / minute per client IP.
  - Mutations (`POST`, `PATCH`, `DELETE`): 40 requests / minute per client IP.
  - AI Assistant: 15 requests / minute per tenant.
- **Worker Isolate Caveat**:
  Cloudflare Workers run in ephemeral V8 isolates distributed across edge points of presence (PoPs). In-memory rate limiting is isolate-local and serves as an initial defense against rapid single-client bursts. For global distributed rate limiting across thousands of concurrent edge nodes, Cloudflare's platform-level Rate Limiting or KV/Durable Object counters should be provisioned.

---

## 4. Object-Level Authorization (IDOR Prevention)

Insecure Direct Object References (IDOR) are structurally eliminated:
- When fetching an invoice by ID (`/api/sales/invoices/:id`), the query executes:
  ```sql
  SELECT * FROM invoices WHERE id = ? AND owner_sub = ?
  ```
- If an entity exists but belongs to another tenant, the API returns `404 Not Found`, giving zero information about the existence of other tenants' records.

---

## 5. Input Sanitization & SQL Injection Defense

1. **Strict SQL Parameterization**: No dynamic string interpolation is ever permitted in SQL statements. Every parameter uses `?` bindings via Cloudflare D1's `.bind(...)` API.
2. **Financial Precision**: All calculations for line items, subtotals, discounts, taxes, and balance dues use strict integer cents or rounded 2-decimal arithmetic (`Math.round(val * 100) / 100`) to prevent floating-point drift.
3. **Identifier Generation**: UUIDv4 strings (`crypto.randomUUID()`) are generated for all entity primary keys, preventing sequential enumeration attacks.

---

## 6. Secrets & Environment Hygiene

- Production credentials (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `FREEBUFF_CLIENT_SECRET`) are stored strictly as Cloudflare Worker Secrets via `wrangler secret put`.
- Secrets are never exposed to frontend code, never rendered in error responses, and never logged in audit trails.
- Production error handlers sanitize stack traces and internal database errors, returning opaque, human-friendly error messages to clients.
