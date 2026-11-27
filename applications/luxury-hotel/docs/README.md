# Aurelle Luxury Hotel Management

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `luxury-hotel` |
| Capability namespace | `hotel` |
| Version | 0.1.0 |
| Workspace | `applications/luxury-hotel` |
| Runtime | cloudflare-worker |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | session-cookie |
| Database | cloudflare-d1 |
| Integration status | `local-only` |
| Files / dependencies | 152 files, 16 declared packages |

## Architecture

D1-backed Worker that also serves the guest-facing site. Integration capabilities are read contracts only.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/src/worker/index.ts`
- Database artefacts: database/migrations/ (4 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

- `admin.ts`
- `admin/auth.ts`
- `admin/dashboard.ts`
- `admin/dining.ts`
- `admin/experiences.ts`
- `admin/finance.ts`
- `admin/guests.ts`
- `admin/housekeeping.ts`
- `admin/index.ts`
- `admin/maintenance.ts`
- `admin/operations.ts`
- `admin/reports.ts`
- `admin/reservations.ts`
- `admin/rooms.ts`
- `admin/settings.ts`
- `admin/spa.ts`
- `admin/team.ts`
- `admin/venues.ts`
- `guest.ts`
- `public.ts`

## Database ownership

Scope `luxury-hotel` on cloudflare-d1 (binding `DB`).

Owned tables:

- `guests`
- `rooms`
- `reservations`
- `venues`
- `experiences`
- `invoices`
- `maintenance_tickets`
- `housekeeping_tasks`
- `staff`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

No runtime environment variables are required.

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `hotel.reservations.read`
- `hotel.guests.read`
- `hotel.rooms.read`
- `hotel.dining.read`

Consumed from other applications:

- `revenue.invoices.read`
- `inventory.products.read`

Published events:

- `hotel.reservation.confirmed`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `node scripts/build-migrations.mjs && vite --host 127.0.0.1` |
| `npm run build` | `node scripts/build-migrations.mjs && vite build && node scripts/postbuild.mjs` |
| `npm run preview` | `vite preview` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:integration` | `node tests/integration.mjs` |
| `npm run db:migrate` | `node scripts/build-migrations.mjs && wrangler d1 migrations apply DB --local` |

## Known limitations

- The Vite root stays at the application root because `@cloudflare/vite-plugin` resolves the Worker entry from `wrangler.jsonc`; frontend and backend source are separated on disk but share that root.
- `deploy.json` points at `dist/luxury-hotel/index.js`, derived from the `wrangler.jsonc` name; this output path has not been verified by a build because dependencies are not installed.
- No automated unit tests; only a scripted integration test (`tests/integration.mjs`) that requires a running server and a populated D1 database.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (cloudflare-d1); connection not exercised in this phase
- Authentication: session-cookie — implemented, verified statically only
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app luxury-hotel`
