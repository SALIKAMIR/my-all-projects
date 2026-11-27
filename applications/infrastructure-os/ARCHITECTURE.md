# Architecture

## Shape of the system

```
Browser (React 19 + Vite)
  ├── TanStack Query cache  ──fetch('/api/…')──┐
  ├── Auth context (session, permissions)      │
  └── Feature modules (design, boq, site, …)   │
                                               ▼
Express 4 API (server/)
  ├── middleware: origin guard → session → CSRF → rate limit
  ├── modules/*/routes.ts   (HTTP + Zod validation)
  ├── modules/*/service.ts  (domain rules, pure where possible)
  ├── modules/resources/*   (metadata-driven CRUD engine)
  └── db/client.ts          (SqlClient over pg or PGlite)
                                               │
                                               ▼
PostgreSQL 16 (PGlite WASM in development, DATABASE_URL in production)
  └── 10 SQL migrations, 60+ tables, all tenant-scoped
```

One package, one `package.json`, one build. The API and the SPA are deployed separately only if desired; in development a single `npm run dev` starts both.

## Request lifecycle

1. `originGuard` rejects state-changing requests whose `Origin` is not `APP_ORIGIN` (or the loopback dev origins).
2. `loadWorkspaceContext` resolves the local workspace, the previewed operational role (`x-demo-role`) and that member's company permissions. There is no cookie, session or credential.
3. Route handlers validate bodies with Zod, call the domain service, and record an audit entry.
5. Errors are normalised by `errorHandler` into `{ error: { code, message, details } }`; Zod issues become `details[]` so the client can map field errors.

## The resource engine

`server/modules/resources` contains a declarative registry of ~40 entities. Each definition declares:

- table, label, scope (`company` or `project`), module and permission prefix,
- field metadata (type, label, required, options, reference target, read-only, help),
- list columns, search fields, default sort and status field.

`routes.ts` turns a definition into:

- `GET /api/resources` — the catalogue visible to the current user,
- `GET /api/resources/:key` — paginated, searchable, sortable, project-scoped list with reference labels resolved,
- `POST/PATCH/DELETE /api/resources/:key[/:id]` — validated writes with audit entries and soft deletes where modelled.

Entities with dedicated business rules (tasks, BOQs, invoices, drawings, documents, approvals, stock) are marked `readOnly` in the registry so their write path stays inside the module that enforces those rules. The frontend `ResourceWorkspace` renders any definition, so new registers do not require a new page.

## Domain services (pure, unit-tested)

- `schedule/service.ts` — dependency graph, cycle detection, topological order, date propagation for FS/SS/FF/SF with lag, critical-path extraction.
- `boq/service.ts` — formula evaluation, totals, CSV parsing.

Both are covered by Vitest tests and are imported by the HTTP layer, so the tested logic is the logic that runs.

## Security model

- Authentication and sessions were removed at the product owner's request. The API trusts the local caller, so the server binds to `127.0.0.1` and refuses a public interface unless `ALLOW_PUBLIC_EXPOSURE=true`.
- Permissions are still evaluated server-side on every route (`requirePermission`) and for project scope (`assertProjectAccess`). Role preview is a workflow demonstration, not a security boundary.
- CSRF tokens are no longer applicable because no cookie carries authority.
- Client accounts are restricted to project membership and receive only approved drawings and client-visible documents; financial aggregates are masked in analytics.
- AI keys are encrypted at rest with AES-256-GCM derived from `ENCRYPTION_SECRET` (or a documented development derivation) and are never returned to the browser.
- Every mutation writes to `audit_logs` with actor, entity, summary, optional metadata and IP.

## Frontend structure

```
src/
  lib/            api client (CSRF, ApiError, upload), types, formatting, navigation, offline queue
  store/auth.tsx  session context and permission helper
  components/     ui primitives, table, overlays, layout shell, command palette, project picker
  features/       one folder per module (dashboard, projects, schedule, design, boq, site, …)
  App.tsx         router and guards
```

Conventions:

- Data access exclusively through TanStack Query; mutations invalidate their keys.
- Every list has loading, empty and error states; destructive actions confirm and report server errors verbatim.
- Forms show field-level validation errors returned by Zod.
- No mock data in the client: empty states are real empty states.

## Deliberate deviations from the original brief

| Brief | Built | Why |
| --- | --- | --- |
| Prisma + PostGIS | SQL schema + parameterised `SqlClient` | Avoids engine downloads/native builds in this environment; schema stays PostgreSQL-compatible and PostGIS-ready |
| Konva | Native Canvas 2D renderer | Full control over CAD hit-testing, snapping and performance without a wrapper |
| React Three Fiber | Plain three.js | Fewer moving parts for a single viewer |
| shadcn/ui + Radix | Hand-built primitives in the project's design language | Radix was not installed; the primitives provide the same accessibility basics (focus trap, aria roles) |
| Zustand | React Query + two small contexts | No global client store was needed |
| PDF.js | Browser PDF viewer + annotation sidecar | Avoids a worker bundle for previews; annotations are stored, not burned into the file |
| XLSX / server PDF | CSV export + print-to-PDF | No spreadsheet or PDF generation dependency is installed |
