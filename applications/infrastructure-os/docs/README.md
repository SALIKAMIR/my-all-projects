# ESSENZIAT Construction & Infrastructure OS

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `infrastructure-os` |
| Capability namespace | `infrastructure` |
| Version | 0.1.0 |
| Workspace | `applications/infrastructure-os` |
| Runtime | node-express |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | session-cookie (organization required) |
| Database | pglite |
| Integration status | `local-only` |
| Files / dependencies | 279 files, 42 declared packages |

## Architecture

PGlite by default with a PostgreSQL driver path. No outbound integration calls are implemented yet; capabilities describe what the API can serve.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/index.ts`
- Database artefacts: database/migrations/ (21 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

No route modules were found in the standard locations; see the backend entry point.

## Database ownership

Scope `infrastructure-os` on pglite (binding `DATABASE_URL`).

Owned tables:

- `projects`
- `engineering_*`
- `commercial_*`
- `procurement_*`
- `quality_*`
- `safety_*`
- `meetings`
- `documents`
- `users`
- `roles`
- `permissions`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `NODE_ENV`
- `PORT`
- `APP_ORIGIN`
- `HOST`
- `ALLOW_PUBLIC_EXPOSURE`
- `AUTOMATION_ENABLED`
- `DATABASE_URL`
- `PGLITE_DIR`
- `STORAGE_DIR`
- `STORAGE_DRIVER`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `SEED_SAMPLE_DATA`
- `AI_PROVIDER`
- `AI_BASE_URL`
- `AI_API_KEY`
- `AI_MODEL`
- `AI_TIMEOUT_MS`
- `AI_MAX_OUTPUT_TOKENS`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM`
- `SESSION_SECRET`
- `SESSION_TTL_HOURS`
- `API_PORT`
- `AI_SECRET_KEY`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `infrastructure.projects.read`
- `infrastructure.procurement.read`
- `infrastructure.vendors.read`
- `infrastructure.finance.read`
- `infrastructure.model.read`

Consumed from other applications:

- `workforce.employees.read`
- `inventory.products.read`

Published events:

- `infrastructure.project.created`
- `infrastructure.purchase_order.issued`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `concurrently -n api,web -c yellow,cyan "npm:dev:server" "npm:dev:client"` |
| `npm run dev:server` | `tsx watch backend/index.ts` |
| `npm run dev:client` | `vite` |
| `npm run db:migrate` | `tsx backend/db/migrate.ts` |
| `npm run db:seed` | `tsx backend/db/seed.ts` |
| `npm run db:seed:showcase` | `tsx backend/db/seed-showcase.ts` |
| `npm run db:seed:empty` | `tsx backend/db/seed.ts --empty` |
| `npm run db:reset` | `tsx backend/db/reset.ts` |
| `npm run typecheck` | `tsc -p tsconfig.json --noEmit` |
| `npm run build` | `npm run typecheck && vite build` |
| `npm run start` | `tsx backend/index.ts` |
| `npm run test` | `vitest run` |
| `npm run test:watch` | `vitest` |
| `npm run test:building-studio` | `vitest run frontend/building-studio` |
| `npm run build:building-studio` | `tsc -p frontend/building-studio/tsconfig.json --noEmit` |
| `npm run package:building-studio` | `bash scripts/package-building-studio.sh` |

## Known limitations

- Runs login-free only from a loopback peer; any non-loopback request must authenticate.
- Role preview renders another role's UI from the same principal; it must never be extended into a permission switch.
- The building-studio modeler remains large and unsplit: `ModelerWorkspace.tsx` (~3.7k lines), `DesignStudioPage.tsx` (~2.9k), `assemblies.ts` (~2.3k), `model-scene.ts` (~1.2k), `modeler.css` (~2.5k). Their responsibilities are not separable without redesigning the editor.
- Build and dependency install were not executed in this phase.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (pglite); connection not exercised in this phase
- Authentication: session-cookie — implemented, verified statically only
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app infrastructure-os`
