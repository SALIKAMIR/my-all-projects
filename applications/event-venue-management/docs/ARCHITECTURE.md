# Architecture

## 1. Runtime shape

```
Browser (React SPA)
   │  same-origin /api  (Vite proxy in development, Express static+S PA in production)
   ▼
Express API  ──►  Prisma  ──►  PostgreSQL 16
   │
   └─ local uploads directory (documents)
```

- Development: `scripts/dev.mjs` finds free API/web ports, starts both processes, waits for health, injects `ESSENZIAT_API_TARGET` into Vite.
- Production: one Express process serves `/api/*` and the built SPA (`app/frontend/dist`). There is no hardcoded API origin in the client.
- Sessions are opaque random tokens stored hashed in PostgreSQL; there is no JWT and no token in browser storage.

## 2. Repository structure

| Path | Responsibility |
| --- | --- |
| `app/backend/src/modules/*` | Domain routers: auth, organization, events, venues, bookings, clients, vendors, catalog, tasks, operations, finance, documents, reports, dashboard, team, notifications, schedules |
| `app/backend/src/middleware` | Session→auth context, RBAC, CSRF, rate limiting, uploads |
| `app/backend/src/utils` | Permission matrix, audit/notification, email delivery, HTTP/error helpers, crypto |
| `app/backend/prisma` | Schema, demo seed, post-push SQL constraints |
| `app/frontend/src/pages` | One page per module plus detail pages and auth pages |
| `app/frontend/src/services` | Typed API clients; the only place that calls `fetch` |
| `app/frontend/src/design-system` | Tokens, buttons, fields, cards, tables, badges, modals, charts, states |
| `app/frontend/src/providers` | Query, toast and authentication context |
| `scripts` | Dynamic-port orchestrator, database readiness/setup |

## 3. Data model (28 models, 20 enums)

**Tenancy and identity:** `Organization`, `User`, `Membership`, `Session`, `PasswordResetToken`, `NotificationPreference`.

**Commercial core:** `Client`, `ClientFollowUp`, `Venue`, `Event`, `Booking`, `Vendor`, `VendorAssignment`, `Service`, `Package`, `PackageItem`.

**Delivery:** `Task`, `TaskComment`, `ScheduleItem`, `StaffAssignment`, `Document`.

**Money:** `Payment`, `Refund`, `Expense`, `Invoice`, `InvoiceItem`.

**System:** `Notification`, `ActivityLog`.

Every business table carries `orgId` with `onDelete: Cascade`; every query filters by the authenticated organization. Monetary columns use PostgreSQL `Decimal(12,2)` (or wider where needed) and are converted to numbers only at the response boundary.

### Database-level guarantees

`scripts/apply-constraints.ts` applies constraints that Prisma cannot express:

- **Venue double-booking prevention:** the API checks conflicts for `CONFIRMED`, `PENDING_APPROVAL` and `COMPLETED` bookings inside a `Serializable` transaction. PostgreSQL additionally enforces a `btree_gist` exclusion constraint on `tsrange(startAt, endAt)`, so two `CONFIRMED` bookings can never overlap even if application logic is bypassed.
- **CHECK constraints:** positive amounts, valid date ordering (`endAt > startAt`), capacity and quantity sanity.
- The script uses `tsrange` (not `tstzrange`) because Prisma stores timestamps without time zone; this avoids PostgreSQL `42P17` on the exclusion operator class.

`prisma db push` is used for development. For production, generate and review a SQL migration (`prisma migrate dev`) before deploying; never run `db push --accept-data-loss` against production.

## 4. Authentication and sessions

1. `POST /api/auth/register` creates an organization, owner membership and notification preferences in one transaction.
2. `POST /api/auth/login` verifies bcrypt hash, removes expired sessions, creates a random 32-byte session token, stores only its SHA-256 hash, and sets an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie.
3. Every protected request loads the session, resolves the active organization from the session and optional `x-org-id` header, and verifies an **ACTIVE membership**. A foreign organization header yields `403`.
4. CSRF uses a readable `essenziat_csrf` cookie and required `x-csrf-token` header (double-submit), compared in constant time. Every unsafe request with a browser `Origin`/`Referer` must also match `APP_ORIGINS`, including login/register, which prevents login CSRF; requests without a session cookie skip only the double-submit token.
5. Auth endpoints are rate-limited (in-memory, per IP) for login/register/forgot-password. For multi-instance deployments move this counter to shared storage.
6. Password change revokes all other sessions for the user. Password reset tokens are single-use, hashed, and every outstanding token is deleted after a successful reset or a newer reset request. Production always refuses to expose reset links, even when `LOG_RESET_LINKS=true` is present.
7. Password-reset and team-invitation email are sent through Resend when `EMAIL_PROVIDER=resend`. `utils/email.ts` posts HTML/text messages to the Resend API. Reset delivery starts after the generic 200 response so provider latency is not added to the request, and a failed send removes the unusable token. Invitation delivery is awaited so the API can report `inviteEmailSent`; a new account's one-time temporary password is returned only when delivery is unavailable or fails. Both flows use `APP_PUBLIC_URL` for links.
8. Production requires explicit `APP_ORIGINS` (no localhost fallback, no wildcard) and `APP_PUBLIC_URL` must be one of those origins; startup fails if either is invalid. API responses are `Cache-Control: no-store`; unknown `/api/*` paths return JSON 404 rather than the SPA. Demo seeding and demo credentials are development-only.

### Role permissions

The authoritative matrix is `app/backend/src/utils/permissions.ts`:

| Permission group | Owner | Admin | Event Mgr | Venue Mgr | Finance Mgr | Operations | Viewer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Read (events, venues, bookings, clients, vendors, catalogue, tasks, operations, documents, reports, team) | ✓ | ✓ | ✓ | ✓ | ✓ | partial | ✓ |
| Events / clients / vendors / catalogue | ✓ | ✓ | ✓ | — | clients/vendors | — | — |
| Venues | ✓ | ✓ | — | ✓ | — | — | — |
| Bookings | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| Tasks / operations | ✓ | ✓ | ✓ | ✓ | — | ✓ | — |
| Finance read | ✓ | ✓ | ✓ | — | ✓ | — | — |
| Finance write | ✓ | ✓ | — | — | ✓ | — | — |
| Settings write / team management | ✓ | ✓ | — | — | — | — | — |

The API re-checks permissions on every route; the UI only hides actions as a convenience.

## 5. API conventions

- All routes live under `/api`.
- Lists return `{ items, total, page, pageSize }`; single resources are wrapped (`{ event }`, `{ venue }`, `{ booking }`, ...).
- Validation failures return `422` with field errors; authorization `403`; missing tenant records `404`; booking overlap `409`.
- Errors use `{ error: { code, message, details? } }`.
- Sorting/pagination use `sort=field:dir`, `page`, `pageSize` and clamped server-side.
- Mutations write an `ActivityLog` and, where relevant, notifications in the same request.

Important domain endpoints:

| Endpoint | Purpose |
| --- | --- |
| `GET /bookings/availability?venueId&startAt&endAt&excludeId` | Conflict check before saving |
| `GET /venues/:id` | Venue + utilisation/revenue/booking stats |
| `GET /clients/:id` | Client + events, bookings, invoices, follow-ups, payments, totals |
| `GET /vendors/:id` | Vendor + assigned events and total spend |
| `GET /operations/overview` | Readiness, tasks, staff, vendors, timeline per event |
| `GET /finance/summary` | Revenue, expenses, refunds, profit, aging, methods, categories |
| `GET /finance/invoices/:id` | Invoice + paid + balance |
| `POST /finance/payments/:id/receipt` (GET) | Structured receipt payload for printing |
| `GET /organization/export` | Organization data export |
| `GET /organization/audit-logs` | Activity trail |

## 6. Frontend architecture

- **Routing:** React Router with lazy-loaded pages, `ProtectedRoute` (session gate) and `PublicOnlyRoute` (auth pages). `/` is the protected app shell; unknown paths render the 404 page.
- **Data:** TanStack Query owns server state. Mutations invalidate the affected keys. Services wrap `api.get/post/patch/delete/upload`; `ApiError` carries status/code/message.
- **Forms:** React Hook Form + Zod, with server field errors surfaced by modals.
- **Auth context:** `useAuth()` exposes `session`, `user`, `organization`, `role`, `permissions`, `can(permission)` and organization switching. The shell clears the query cache when switching organizations.
- **Design system:** CSS custom properties consumed by Tailwind (`canvas`, `surface`, `elevated`, `ink`, `muted`, `faint`, `line`, `line-strong`, `subtle`), Instrument Serif + Inter, 16px card radius, 180–360ms motion, reduced-motion support.
- **Accessibility:** semantic headings, labelled fields, keyboard-closable modals/dropdowns, visible focus rings, status text in addition to colour.

## 7. Security posture

- Helmet, disabled `x-powered-by`, explicit CORS allowlist, JSON/urlencoded size limits.
- Parameterized Prisma queries and organization filters on every resource lookup.
- CSRF double-submit on all mutating session requests; constant-time comparison.
- Uploads: Multer disk storage with size/type restrictions; files served only through authenticated endpoints.
- No secrets in the frontend bundle. Environment secrets stay in `.env`/host secret storage.
- Audit trail for logins and business mutations.

## 8. Known trade-offs

- Uploads use local disk; a multi-instance deployment needs shared/object storage.
- Auth rate limiting is per process (move to Redis/Postgres for horizontal scaling).
- Invoice PDFs are not generated server-side; receipts are printable from structured data.
- Password-reset and team-invitation email use Resend. Invitations to existing accounts have no temporary-password fallback because no new password is issued; if delivery fails, the member is still added and the API reports `inviteEmailSent: false`. Provider delivery runs in-process, so a multi-instance deployment should move it to a durable queue if guaranteed delivery matters.
- The visual reference was not supplied, so the monochrome editorial design is an intentional approximation.
