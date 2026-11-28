# ESSENZIAT — Event & Venue Management OS

A production-oriented, multi-tenant operating system for event and venue businesses: event lifecycle, venue availability, bookings, CRM, vendors, service packages, on-site operations, tasks, team roles and a complete finance ledger.

Built by **ESSENZIAT DIGITAL** with React, TypeScript, Express, Prisma and PostgreSQL.

---

## What is included

| Area | Capabilities |
| --- | --- |
| Dashboard | Revenue and booking pipeline, next events, deadlines, follow-ups, activity, venue utilisation |
| Events | Full lifecycle from inquiry to completion, priorities, budgets, managers, timeline, documents, duplicate |
| Venues | Capacity, pricing, status/maintenance, facilities, utilisation and revenue, booking calendar |
| Bookings | Availability checks, overlap prevention at API and database level, statuses, guests, amounts |
| Calendar | Month/week schedule of events, bookings, blocks and task deadlines |
| Clients / CRM | Companies, categories, contacts, follow-ups, payment history, business totals |
| Vendors | Categories, contacts, assignments, spend, event participation |
| Services & packages | Reusable services, package composition and pricing |
| Operations | Per-event readiness, staffing, vendor assignments, setup schedule and checklists |
| Tasks & team | Assignment, priority, due dates, comments; invitations and role management |
| Finance | Manual payments, refunds, expenses, invoices with line items/tax, receipts, aging, P&L |
| Documents | Upload and link files to events, venues, bookings, clients and vendors |
| Reports | Revenue trends, event/venue/client/vendor performance, booking conversion |
| Notifications | In-app notifications, unread counts and activity audit trail |
| Settings | Organization profile, currency/tax, notification preferences, security, data export |

Seven server-enforced roles: **Owner, Administrator, Event Manager, Venue Manager, Finance Manager, Operations Staff, Viewer**. Every record is scoped to an organization; changing an organization header cannot cross tenant boundaries.

## Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS, React Router 6, TanStack Query 5, React Hook Form + Zod, Framer Motion, Recharts, Lucide
- **Backend:** Node.js, Express 4 (ESM), Prisma 6, PostgreSQL 16, Zod, bcryptjs, Helmet, Multer
- **Tests:** Vitest + Supertest (API), Vitest + Testing Library (frontend), Playwright (E2E)

## Repository layout

```
ESSENZIAT-EVENT-VENUE-MANAGEMENT-OS/
├─ app/
│  ├─ backend/          Express API, Prisma schema, seed, constraints, API tests
│  └─ frontend/         React SPA, design system, pages, services, unit tests
├─ docs/                Architecture and deployment documentation
├─ infrastructure/      PostgreSQL Docker Compose
├─ scripts/             Dynamic-port dev orchestrator and database setup
├─ tests/e2e/           Playwright journeys
├─ playwright.config.ts
├─ .env.example
└─ package.json         npm workspaces and root commands
```

## Quick start

### Prerequisites

- Node.js **20.11+** and npm 10+
- Docker Desktop (or any PostgreSQL 16 server)
- Free ports: the dev script picks them automatically (API starts at 4000, web at 5173, first free)

### 1. Install

```bash
npm install
```

### 2. Start PostgreSQL

The development database is isolated from any other local project and listens on **55432** (not 5432):

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

If the dedicated container already exists:

```bash
docker start essenziat-postgres
```

### 3. Configure the API

```bash
cp config/env.example backend/.env
```

The example values match the Compose container. Change `DATABASE_URL` for any other database. Never commit `.env`.

### 4. Run everything

```bash
npm run dev
```

This single command:

1. verifies PostgreSQL is reachable;
2. generates the Prisma client, pushes the schema, applies database constraints and seeds the demo workspace when needed;
3. starts the API on the first free port and waits for `/api/health`;
4. starts Vite on the next free port, proxying same-origin `/api` to the API;
5. prints the actual URLs.

Open the printed **Ready →** URL (normally `http://localhost:5173`).

### Demo workspace

```
Email:    demo@essenziat.dev
Password: DemoPass1234
```

The demo organization (**Northwind Events**) is seeded with realistic venues, clients, events, bookings, invoices and payments. New registrations start with an empty organization.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Database check, API + web with dynamic ports |
| `npm run build` | Type-check and build API + frontend for production |
| `npm run typecheck` | TypeScript checks in both workspaces |
| `npm run lint` | ESLint in both workspaces |
| `npm test` | API integration tests + frontend unit tests |
| `npm run test:backend` | Supertest suite against PostgreSQL |
| `npm run test:frontend` | Vitest + Testing Library suite |
| `npm run test:e2e` | Playwright journeys (see below) |
| `npm run db:setup` | Push schema, apply constraints, seed demo data |
| `npm run db:reset` | Reset the development database and reseed |
| `npm run db:seed` | Seed demo data only |
| `npm run db:constraints` | Re-apply PostgreSQL exclusion/CHECK constraints |
| `npm run start:prod` | Run the built API (serves the built SPA when present) |

## Tests

```bash
npm test
```

- **API (24 tests):** health, registration/session, CSRF rejection, login, password-reset delivery and failure cleanup, team-invitation delivery and temporary-password fallback, cross-organization isolation, `x-org-id` spoof rejection, viewer RBAC, booking conflicts and capacity, payments/receipts/voiding, finance summary.
- **Frontend (11 tests):** API transport, formatting and status badge rendering.

### End-to-end

The app chooses its own ports, so start it first and point Playwright at the printed URL:

```bash
npm run dev
# in a second terminal, if the web port is not 5173:
E2E_BASE_URL=http://localhost:<port> PW_HEADED=1 npm run test:e2e
```

On Node 24/Windows, prefix with `NODE_OPTIONS=--no-experimental-strip-types` so Playwright's TypeScript loader does not collide with Node's native type stripping. Headless Chromium is unstable in some Windows/RDP sessions; `PW_HEADED=1` runs the same tests in a visible window and is supported by the config. CI stays headless by default.

The journeys are read-only: signed-out redirect, incorrect-password error, demo owner login, session persistence and navigation. They do not create or delete demo records.

## Configuration

All backend configuration lives in `app/backend/.env` (see `config/env.example`):

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | — | PostgreSQL connection string (required) |
| `PORT` | `4000` | Overridden by the dev orchestrator |
| `APP_ORIGINS` | localhost origins | Comma-separated CORS and CSRF origins; required in production |
| `APP_PUBLIC_URL` | first `APP_ORIGINS` entry | Canonical origin used in emailed reset links |
| `EMAIL_PROVIDER` | `none` | Set to `resend` to deliver password-reset and invitation email |
| `RESEND_API_KEY` | — | Required when `EMAIL_PROVIDER=resend` |
| `EMAIL_FROM` | — | Verified Resend sender, e.g. `ESSENZIAT <no-reply@your-domain.com>` |
| `RESEND_API_URL` | `https://api.resend.com` | Test-only override for a local mock; production requires HTTPS |
| `SESSION_COOKIE_NAME` | `essenziat_session` | Opaque session cookie |
| `CSRF_COOKIE_NAME` | `essenziat_csrf` | Double-submit CSRF cookie |
| `SESSION_TTL_DAYS` | `14` | Server-side session lifetime |
| `UPLOADS_DIR` | `app/backend/uploads` | Document storage directory |
| `MAX_UPLOAD_MB` | `15` | Upload size limit |
| `LOG_RESET_LINKS` | `true` in development | Prints reset links when no email provider is configured |
| `SEED_DEMO_DATA` | `true` | Seed the Northwind demo workspace |

## External services and honest limitations

This deployment intentionally contains **no fabricated integrations**:

- **Email:** password reset and team invitations support Resend (`EMAIL_PROVIDER=resend`). Invitations email a sign-in link and, for new accounts, a one-time temporary password; when delivery is unavailable or fails, the API returns that password as the fallback. Without a provider, development logs reset links and invitations use the temporary-password fallback. Booking, task, payment and weekly-digest emails are not sent yet.
- **Payments:** payments are recorded **manually** (cash, bank transfer, card, cheque, other). There is no card processor and no fake “payment succeeded” state.
- **Documents:** stored on the API host’s local disk through `UPLOADS_DIR`. Use a persistent volume or replace the storage adapter with object storage for multi-instance deployments.
- **Invoice PDF:** receipts are available from the API (`GET /api/finance/payments/:id/receipt`) and printable in the UI; server-side invoice PDF generation is not implemented.
- **AI:** none. There are no AI features, prompts or hidden model calls.

## Production

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full checklist. In short:

```bash
npm ci
npm run build
NODE_ENV=production DATABASE_URL=... APP_ORIGINS=https://your-domain \
  APP_PUBLIC_URL=https://your-domain UPLOADS_DIR=/var/lib/essenziat/uploads \
  LOG_RESET_LINKS=false EMAIL_PROVIDER=resend RESEND_API_KEY=... \
  EMAIL_FROM="ESSENZIAT <no-reply@your-domain.com>" \
  npm run start:prod
```

The API serves `app/frontend/dist` in production, so the browser and API share one origin and no API URL is hardcoded. Terminate TLS at a reverse proxy, keep PostgreSQL private, and back up both the database and the uploads directory.

## Design language

The interface uses a warm monochrome system — canvas `#f2f0ec`, paper surfaces, charcoal ink, hairline borders, Instrument Serif display type, Inter UI type, restrained motion and muted status colours. The brief referenced an “Atelier AI Workspace”; **that reference was not supplied**, so this is a deliberate approximation of the described premium, quiet, editorial direction rather than a pixel-for-pixel reproduction.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — data model, auth, RBAC, API and frontend structure
- [Deployment](docs/DEPLOYMENT.md) — environment, build, reverse proxy, backups and hardening
