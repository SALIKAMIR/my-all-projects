# Database

## Engine

The application uses PostgreSQL semantics. The connection layer (`server/db/client.ts`) exposes a small `SqlClient` (`query`, `withTransaction`) over either:

- **PGlite** (`@electric-sql/pglite`) — PostgreSQL compiled to WASM, stored on disk at `PGLITE_DIR` (default `.data/pglite`). This is the development default.
- **node-postgres** — used when `DATABASE_URL` is set. This is the production path.

Both speak the same SQL, so migrations, queries and transactions are identical. Application-generated UUIDs are used everywhere (`uuid()`), and enumerations are `text` + `CHECK` constraints for portability.

> **Honest note:** nothing in this build silently falls back to browser storage. If the database cannot be opened, the API refuses to start.
>
> **Single process only:** PGlite is an embedded engine. Never run another Node script against `.data/pglite` while the API is running; concurrent access aborts the WASM backend and can corrupt the directory. Stop the API before running migrations, seeds or maintenance scripts.

## Migrations

Applied in filename order by `npm run db:migrate`, tracked in `schema_migrations`:

| Migration | Contents |
| --- | --- |
| `001_core.sql` | companies, users, roles, permissions, memberships, sessions, invitations, audit logs, notifications, files |
| `002_projects.sql` | projects, phases, memberships, milestones, tasks, dependencies, baselines, risks, issues, resources, calendars |
| `003_engineering.sql` | buildings, floors, rooms, drawings, layers, versions, comments, annotations, measurements, revisions, model references |
| `004_commercial.sql` | cost codes, budgets, BOQs, BOQ items, estimates, contracts, variations, invoices, invoice lines, payments, expenses |
| `005_procurement.sql` | material items, suppliers, quotations, requisitions, purchase orders, lines, goods receipts, warehouses, stock balances, stock transactions, transfers, consumption |
| `006_operations.sql` | sites, diaries, site instructions, workers, attendance, contractors, work orders, equipment, assignments, usage logs, maintenance, daily progress reports and their labour/material/equipment entries |
| `007_quality_safety.sql` | inspection templates, inspections, results, NCRs, corrective actions, safety records, incidents |
| `008_collaboration.sql` | documents, versions, annotations, RFIs, comments, threads, messages, announcements, meetings, client portal access |
| `009_system.sql` | AI provider settings, conversations, messages, integrations, automation rules and executions, report definitions, project templates |
| `010_meetings.sql` | meeting attendees and action items |
| `011_integration.sql` | DPR→task link and progress, BOQ→requisition link, payment idempotency keys, document links |
| `012_automation_backup.sql` | automation scheduler metadata and deduplication, restore run history |

## Tenancy

Every business table carries `company_id` with a foreign key to `companies`. Project-scoped tables also carry `project_id`. The API never trusts a `company_id` from the client: it uses the session's active company. Access to project data is additionally checked against `project_memberships` for client and contractor roles.

## Stock integrity

`stock_balances` is keyed by `(company_id, warehouse_id, item_id)`. All movement goes through `postStockMovement`, which:

1. verifies the warehouse belongs to the company,
2. locks the balance row,
3. rejects any movement that would make the balance negative (`conflict` error),
4. inserts a `stock_transactions` row with `quantity`, `balance_after`, `type`, `reason` and `created_by`,
5. writes the new balance.

Receipts, consumption, transfers and adjustments all use this path, so the audit trail is complete and negative stock is impossible.

## Audit and traceability

`audit_logs` stores company, optional project, user, action, entity type/id, summary, JSONB metadata, IP and timestamp. It is append-only through the application (no update route). The Administration → Audit log page reads it through `GET /api/companies/audit`.

## Backup and recovery

- `GET /api/workspace/backup/info` (company admin only) lists row counts per table and applied migrations.
- `GET /api/workspace/backup/export` streams a company-scoped JSON dump of every table.
- Restore from the UI is **additive and validated**: rows are inserted only when their id/unique key does not exist, existing records are never deleted or overwritten, and the response reports inserted, skipped and warnings. The user must type `RESTORE`.
- A destructive full-database replacement is still performed with PostgreSQL tooling (`pg_restore`) or by rebuilding the PGlite directory.

### Rebuilding the development database

```powershell
npm run db:reset      # drops .data/pglite and re-applies migrations
npm run db:seed       # sample workspace
# or
npm run db:seed:empty # clean workspace without sample transactions
```

If PGlite reports `RuntimeError: Aborted()` at startup, the local data directory is usually corrupt (for example after a forced kill or a second process opening it). Move `.data/pglite` aside and run the two commands above; the schema and seeds recreate the workspace. This happened once during development and is documented in `DEVELOPMENT-STATUS.md`.

## Production notes

- Set `DATABASE_URL` and run `npm run db:migrate` before the first start.
- Enable automated backups at the provider level; the in-app export is a convenience, not a backup strategy.
- PostGIS can be enabled in the same database and used by future spatial features; the current schema stores geometry as JSONB in `drawings.native_data`.
