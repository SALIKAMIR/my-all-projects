# ESSENZIAT Workforce OS (HRM + PM)

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `workforce-hrm-pm` |
| Capability namespace | `workforce` |
| Version | 1.0.0 |
| Workspace | `applications/workforce-hrm-pm` |
| Runtime | node-express |
| API base path | `/api/v1` |
| Health path | `/api/v1/health` |
| Authentication | bearer-jwt (organization required) |
| Database | postgresql (fallback: json-file) |
| Integration status | `local-only` |
| Files / dependencies | 60 files, 2 declared packages |

## Architecture

PostgreSQL when DATABASE_URL is set, otherwise a durable JSON file store. The JSON store mode is single-writer and intended for development only.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/src/index.ts`
- Database artefacts: none
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

No route modules were found in the standard locations; see the backend entry point.

## Database ownership

Scope `workforce-hrm-pm` on postgresql (binding `DATABASE_URL`).

Owned tables:

- `organizations`
- `users`
- `departments`
- `employees`
- `attendance`
- `leaves`
- `payroll_runs`
- `projects`
- `tasks`
- `time_entries`
- `job_openings`
- `candidates`
- `activity_log`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `PORT`
- `NODE_ENV`
- `JWT_SECRET`
- `DATABASE_URL`
- `DATA_STORE_PATH`
- `AI_PROVIDER`
- `AI_API_KEY`
- `AI_BASE_URL`
- `AI_MODEL`
- `APP_ORIGINS`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `workforce.employees.read`
- `workforce.departments.read`
- `workforce.projects.read`
- `workforce.timesheets.read`

Consumed from other applications:

- none

Published events:

- `workforce.employee.created`
- `workforce.payroll.processed`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `npm run dev --workspaces` |
| `npm run build` | `npm run build --workspaces` |
| `npm run test` | `npm run test --workspace=@essenziat/workforce-server` |
| `npm run lint` | `npm run lint --workspaces` |

## Known limitations

- Without `DATABASE_URL` the server falls back to a single-writer JSON file store intended for development only.
- `backend/src/index.ts` (~1.6k lines) still contains route registration and several handlers; splitting it further requires redesigning the router composition.
- Backend tests need a database and were not executed in this phase.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (postgresql); connection not exercised in this phase
- Authentication: bearer-jwt — implemented, verified statically only
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app workforce-hrm-pm`
