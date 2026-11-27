# ESSENZIAT Event & Venue Management OS

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `event-venue-management` |
| Capability namespace | `event` |
| Version | 1.0.0 |
| Workspace | `applications/event-venue-management` |
| Runtime | node-express |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | session-cookie (organization required) |
| Database | postgresql |
| Integration status | `local-only` |
| Files / dependencies | 158 files, 1 declared packages |

## Architecture

Prisma schema + session-cookie auth with organization membership validation.

- Frontend source: `frontend/` — entry `frontend/index.html`
- Backend source: `backend/` — entry `backend/src/server.ts`
- Database artefacts: database/prisma/ (2 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

- `auth/routes.ts`
- `auth/service.ts`
- `bookings/routes.ts`
- `bookings/service.ts`
- `catalog/routes.ts`
- `clients/routes.ts`
- `dashboard/routes.ts`
- `documents/routes.ts`
- `events/routes.ts`
- `finance/expenses.ts`
- `finance/helpers.ts`
- `finance/invoices.ts`
- `finance/payments.ts`
- `finance/routes.ts`
- `index.ts`
- `notifications/routes.ts`
- `operations/routes.ts`
- `organization/routes.ts`
- `reports/routes.ts`
- `schedules/routes.ts`
- `tasks/routes.ts`
- `team/routes.ts`
- `vendors/routes.ts`
- `venues/routes.ts`

## Database ownership

Scope `event-venue-management` on postgresql (binding `DATABASE_URL`).

Owned tables:

- `organizations`
- `memberships`
- `users`
- `clients`
- `venues`
- `events`
- `bookings`
- `vendors`
- `invoices`
- `payments`
- `expenses`
- `tasks`
- `schedules`
- `documents`
- `notifications`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `DATABASE_URL`
- `PORT`
- `APP_ORIGINS`
- `SESSION_COOKIE_NAME`
- `CSRF_COOKIE_NAME`
- `SESSION_TTL_DAYS`
- `UPLOADS_DIR`
- `MAX_UPLOAD_MB`
- `LOG_RESET_LINKS`
- `SEED_DEMO_DATA`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `events.bookings.read`
- `events.venues.read`
- `events.clients.read`
- `events.finance.read`
- `events.vendors.read`

Consumed from other applications:

- `revenue.invoices.read`
- `inventory.products.read`

Published events:

- `event.booking.confirmed`
- `event.invoice.issued`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `node scripts/dev.mjs` |
| `npm run start` | `node scripts/dev.mjs` |
| `npm run build` | `npm run build --workspace backend && npm run build --workspace frontend` |
| `npm run typecheck` | `npm run typecheck --workspace backend && npm run typecheck --workspace frontend` |
| `npm run lint` | `npm run lint --workspace backend && npm run lint --workspace frontend` |
| `npm run test` | `npm run test --workspace backend && npm run test --workspace frontend` |
| `npm run test:backend` | `npm run test --workspace backend` |
| `npm run test:frontend` | `npm run test --workspace frontend` |
| `npm run test:e2e` | `playwright test` |
| `npm run db:setup` | `node scripts/db-setup.mjs` |
| `npm run db:push` | `npm run db:push --workspace backend` |
| `npm run db:migrate` | `npm run db:migrate --workspace backend` |
| `npm run db:seed` | `npm run db:seed --workspace backend` |
| `npm run db:reset` | `npm run db:reset --workspace backend` |
| `npm run db:constraints` | `npm run db:constraints --workspace backend` |
| `npm run start:prod` | `npm run start --workspace backend` |

## Known limitations

- `prisma generate` must run before typechecking or building (postinstall/`db:generate`); a clean checkout without Prisma Client will not typecheck.
- Backend tests require a reachable PostgreSQL database; they were not executed in this phase.
- Prisma schema and seed moved to `database/prisma`; all Prisma tooling paths were updated and `prisma generate` was verified.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (postgresql); connection not exercised in this phase
- Authentication: session-cookie — implemented, verified statically only
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app event-venue-management`
