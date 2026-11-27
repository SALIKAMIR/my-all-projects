# ESSENZIAT — Construction & Infrastructure OS

A local-first construction management and engineering platform: portfolio delivery, an interactive 2D CAD studio, schedule control with a real Gantt engine, quantity take-off and BOQ pricing, procurement and stock control, site reporting with offline capture, quality/safety, meetings and RFIs, approvals, analytics, reports, exports and a grounded AI assistant.

**There is no sign-in.** Opening the app loads the local workspace directly. An operational role preview in the header changes which workflows are visible, but it is not security.

---

## Run it (Windows PowerShell)

```powershell
cd C:\Users\musar\.config\freebuff-desktop\local-projects\2f2a0462-23b6-40d6-a92f-21c8e97d1f32
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:5173. Or run the helper:

```powershell
.\start.ps1
```

`start.ps1` checks Node and dependencies, creates `.env` on first run, applies migrations and seeds the baseline workspace if the database is absent, then starts the API and web server and prints the URL.

The API binds to `127.0.0.1` by default. Binding to a non-loopback address is refused unless `ALLOW_PUBLIC_EXPOSURE=true`; anyone who can reach the port has full access, so keep it local.

The seeded workspace contains baseline delivery, cost and quality records so every module has something to render. For an empty company run `npm run db:seed:empty` (no projects or transactions).

---

## What is implemented

- **Login-free local workspace** — the server resolves the first workspace and a seeded member for the previewed role on every request. No cookies, sessions, CSRF tokens or credentials.
- **Role preview** — Company Owner, Project Manager, Architect, Quantity Surveyor, Site Engineer, Finance Manager, Client and other seeded roles. Switching reloads the workspace with that role's permissions. Clearly labelled as a preview, not access control.
- **Command Center** — portfolio KPIs, cash flow, budget variance, risks, approvals and shortages from saved records; configurable widgets; print/export.
- **Projects** — create, edit, duplicate, archive, phase/milestone/task management, team, documents, activity, risks and issues.
- **Gantt** — FS/SS/FF/SF dependencies with lag, drag/resize, server date propagation, cycle rejection, critical path, baselines, keyboard nudging, undo/redo, day/week/month zoom.
- **CAD studio** — canvas drawing with walls, rooms, doors, windows, columns, polygons, dimensions, text and measurement; layers; snapping; area/perimeter totals from geometry and scale; revisions and comparison; comments; save/reopen; SVG and PDF.
- **3D viewer** — three.js extrusion of stored walls and rooms with orbit controls (openings are not subtracted).
- **BOQ & take-off** — server-evaluated formulas, approval locking, revisions, CSV and XLSX import, CSV/XLSX/PDF export, take-off linkage and one-click requisition generation.
- **Procurement & inventory** — requisitions, approvals, POs, goods receipts, consumption, transfers, adjustments; negative stock impossible; every movement stores balance-after, reason and source.
- **Site operations** — daily reports with labour/plant returns and optional task progress; supervisor verification writes that progress into the schedule; IndexedDB offline drafts with idempotent sync.
- **Quality & safety** — inspections, checklists, NCRs, corrective actions, safety records and incidents.
- **Finance** — budgets, cost codes, invoices, payment recording with idempotency keys, reversals, variance, cash flow, invoice PDF.
- **Collaboration** — versioned documents and annotations, discussions, RFIs, meetings, approvals with decision chains and audit.
- **Intelligence** — analytics, SQL reports with CSV, a database-backed automation scheduler, global search, and an OpenAI-compatible AI assistant.
- **Exports** — genuine XLSX workbooks (BOQ, inventory, procurement, tasks, finance) and PDF documents (BOQ, invoice, DPR, purchase order) generated server-side.
- **Backup & validated restore** — company-scoped JSON export, checksum, additive restore that never deletes or overwrites, with explicit `RESTORE` confirmation and a skip report.
- **Workspace shell** — nine navigation workspaces with collapsible groups, command palette, breadcrumbs and global search; tokens for seven colour families, per-module accents, ambient depth, density and motion preferences stored on the workstation; engineering drawing colours independent of the interface theme.

## Verification performed

- `npx tsc --noEmit` — passed.
- `npm test` — 19 unit tests (schedule, BOQ, date arithmetic) — passed.
- `npm run build` — passed.
- API smoke checks without any credentials: session, projects, schedule, dashboard, BOQ, drawings, site, quality, finance, procurement, inventory, reports, automation, audit, backup and restore.
- Live checks of XLSX and PDF downloads (valid `%PDF` / ZIP XLSX), BOQ → requisition, DPR verification → task progress, automation run-due, backup restore.
- Browser checks: dashboard, Gantt, CAD studio and 3D viewer rendered; a Gantt crash caused by timestamp-formatted dates was found and fixed. Console showed no application errors. Other screens were loaded through the router without errors but were not individually exercised.

Details, including what was not tested, are in [DEVELOPMENT-STATUS.md](./DEVELOPMENT-STATUS.md).

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DATABASE.md](./DATABASE.md)
- [API.md](./API.md)
- [MODULES.md](./MODULES.md)
- [AI-INTEGRATION.md](./AI-INTEGRATION.md)
- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [DEVELOPMENT-STATUS.md](./DEVELOPMENT-STATUS.md)

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | API + Vite together |
| `npm run dev:server` | API only (tsx watch) |
| `npm run dev:client` | Vite only |
| `npm run build` | Typecheck and build the client |
| `npm start` | API in production mode (serves `dist`) |
| `npm run db:migrate` | Apply SQL migrations |
| `npm run db:seed` | Workspace with baseline records |
| `npm run db:seed:empty` | Empty workspace |
| `npm run db:reset` | Drop and rebuild the local database |
| `npm test` | Vitest unit tests |

## Stack

React 19 · TypeScript · Vite 6 · Tailwind v4 · TanStack Query · Recharts · three.js · lucide-react · Express 4 · Zod · ExcelJS · PDFKit · PostgreSQL (PGlite embedded in development, real PostgreSQL via `DATABASE_URL`).

## Honest limitations

- PGlite is a single-process development database. Never run a second script against `.data/pglite` while the API is running; doing so can abort and corrupt the directory (this happened twice during development and is documented).
- The CAD studio does not yet include circle/arc tools, object grouping or rotate handles.
- Document preview uses the browser PDF viewer; annotations are stored beside the file, not burned into the PDF.
- No IFC import, no opening subtraction in 3D, no DWG support.
- Automation runs in-process every 60 seconds; horizontally scaled deployments would need a database lock.
- AI streaming and tool execution are not implemented.
- Restore is additive and validated, not a destructive replace. Full database replacement is still a PostgreSQL restore operation.
- No end-to-end Playwright suite is included; browser verification was performed interactively.
