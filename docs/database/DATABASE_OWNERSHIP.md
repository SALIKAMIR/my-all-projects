# Database ownership

Every application owns exactly one database scope. A scope is the application id; tables
are unique **within** a scope, not globally — two applications may both own an `invoices`
table because they are different databases with different business meaning.

The machine-readable source is `platform/integration/registry.json` (`database.scope`,
`database.engine`, `database.ownedTables`), validated by
`tooling/validation/validate-databases.mjs`.

## Ownership map

| Application | Engine | Scope | Migration/schema location | Key tables owned |
| --- | --- | --- | --- | --- |
| team-management | none | `team-management` | — | none (forms validated, not stored) |
| infrastructure-os | PGlite (PostgreSQL-compatible) | `infrastructure-os` | `database/migrations` | projects, engineering_*, commercial_*, procurement_*, quality_*, safety_*, meetings, documents, users, roles, permissions |
| shopping-web | none | `shopping-web` | — | none (browser state only) |
| school-management | PostgreSQL (PGlite fallback) | `school-management` | `database/migrations` | students, guardians, staff, classes, attendance, exams, fees, invoices, payments, payroll_runs, roles, user_roles, organizations, campuses |
| luxury-hotel | Cloudflare D1 | `luxury-hotel` | `database/migrations` | guests, rooms, reservations, venues, experiences, invoices, maintenance_tickets, housekeeping_tasks, staff |
| gym-management | PostgreSQL (PGlite fallback) | `gym-management` | `database/migrations` | organizations, branches, members, memberships, plans, subscriptions, invoices, payments, attendance, classes, workouts, leads, staff, users, roles, user_roles |
| restaurant-management | PostgreSQL | `restaurant-management` | `database/migrations` | platform_tenants, organizations, branches, users, tables, purchasing, taxes, orders, menus, recipes, inventory_items, suppliers, staff, shifts, expenses, loyalty |
| event-venue-management | PostgreSQL (Prisma) | `event-venue-management` | `database/prisma` | organizations, memberships, users, clients, venues, events, bookings, vendors, invoices, payments, expenses, tasks, schedules, documents, notifications |
| inventory-management | SQLite (`node:sqlite`) | `inventory-management` | `database/schemas/001_core.sql` | products, variants, categories, suppliers, warehouses, batches, movements, purchases, sales, customers, customer_invoices, customer_payments, returns, users, user_sessions, integration_events |
| revenue-crm | Cloudflare D1 | `revenue-crm` | `database/migrations` | leads, contacts, companies, deals, tasks, activities, invoices, invoice_items, payments, quotations, sales_orders, files |
| workforce-hrm-pm | PostgreSQL (JSON file fallback) | `workforce-hrm-pm` | `database/migrations` | organizations, users, departments, employees, attendance, leaves, payroll_runs, projects, tasks, time_entries, job_openings, candidates, activity_log |

## Shared entities and why they stay separate

| Concept | Applications involved | Decision |
| --- | --- | --- |
| Person | CRM contacts, hotel guests, school guardians/students, gym members, event clients | Kept separate. Each row models a distinct business relationship with its own lifecycle, consent and history. No universal person table was created. |
| Employee / staff | workforce (`employees`), infra/gym/school/hotel/restaurant (`staff` or `users`) | workforce is the authoritative HR record. Other applications keep their own operational staff rows and may reference workforce by id once an integration is implemented. |
| Organization / tenant | school, gym, restaurant, event, workforce, infra | Kept separate per database. Collapsing them would require a shared migration history that does not exist. |
| Invoices / payments | CRM, school, gym, hotel, event, inventory | Separate ledgers per application. Aggregating them is an integration concern, not a schema merge. |

## Migration status

- All existing migration files were preserved in place during the restructure; paths were
  updated in each application's tooling (`wrangler.jsonc` `migrations_dir`, Prisma `schema`,
  custom migration runners).
- No migration was rewritten, squashed, reset or re-ordered.
- No database was migrated or seeded during this phase.
- `validate-databases.mjs` checks duplicate migration prefixes per application and reports
  any engine declaration that has no migrations, schema or runtime database behind it.

### Verified this phase

| Check | Result |
| --- | --- |
| inventory SQLite schema extraction | `database/schemas/001_core.sql` (1,084 lines of DDL) applies cleanly to a fresh in-memory database: **73 tables, 81 indexes** |
| inventory runtime database preserved | `data/nexus.db` read-only inspection: **73 tables**, every table in the extracted schema exists in the live database (no drift) |
| event Prisma schema relocation | `prisma generate` with `schema = ../database/prisma/schema.prisma` succeeded (Prisma 6.19.3); backend typecheck then passed |
| Cloudflare migrations dir | hotel and CRM `migrations_dir` point at `database/migrations`; local `.wrangler` D1 state preserved |

## Runtime data preserved (not source, not deleted)

| Artefact | Application | Classification |
| --- | --- | --- |
| `data/nexus.db` (+ WAL/SHM) | inventory-management | live local business data — preserved |
| `.data/pglite` | infrastructure-os | local development database — preserved |
| `backend/data-store.json` | workforce-hrm-pm | JSON fallback store with real local records — preserved |
| `.wrangler/state` (D1 sqlite) | luxury-hotel, revenue-crm, team-management | local Cloudflare state — preserved |
| `.postgres/`, `run/` | restaurant-management | local PostgreSQL data dir and runtime markers — preserved |
| `dist/`, `*.log`, `test-results/` | several | generated output — removed |

Exports never include runtime databases: `tooling/project-export/export.mjs` strips `data/`,
`*.db`, `*.db-wal`, `*.db-shm`, `.wrangler/`, `.postgres/` and `.data/`.

## Transaction and integrity notes

- inventory: every multi-statement write goes through `tx()` (`BEGIN`/`COMMIT`/`ROLLBACK`)
  in `backend/db.js`; foreign keys are enabled per connection (`PRAGMA foreign_keys = ON`).
- PostgreSQL applications rely on their existing transaction wrappers
  (`shared/packages/database-utils` provides a generic one, not yet adopted).
- D1 applications have no interactive transactions; batch statements are used where the
  existing code already did.
- Tenant isolation is enforced in queries, not by shared database users. Where an
  application has PostgreSQL RLS migrations (school), they remain in its migration history.
