# ESSENZIAT RESTAURANT OS

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `restaurant-management` |
| Capability namespace | `restaurant` |
| Version | 0.1.0 |
| Workspace | `applications/restaurant-management` |
| Runtime | node-express |
| API base path | `/api/v1` |
| Health path | `/api/v1/health` |
| Authentication | session-cookie (organization required) |
| Database | postgresql |
| Integration status | `local-only` |
| Files / dependencies | 185 files, 2 declared packages |

## Architecture

Kysely + PostgreSQL with a bundled local server in development. Production authentication is not implemented (see security audit).

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/src/server.ts`
- Database artefacts: database/migrations/ (5 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

- `pos/index.ts`
- `pos/router.ts`
- `purchasing/index.ts`
- `purchasing/router.ts`
- `recipes/index.ts`
- `recipes/router.ts`
- `suppliers/index.ts`
- `suppliers/router.ts`
- `tables/index.ts`
- `tables/router.ts`
- `taxes/index.ts`
- `taxes/router.ts`

## Database ownership

Scope `restaurant-management` on postgresql (binding `ESENZIAT_DATABASE_URL`).

Owned tables:

- `platform_tenants`
- `organizations`
- `branches`
- `users`
- `tables`
- `purchasing`
- `taxes`
- `orders`
- `menus`
- `recipes`
- `inventory_items`
- `suppliers`
- `staff`
- `shifts`
- `expenses`
- `loyalty`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `ESENZIAT_ENV`
- `ESENZIAT_DATABASE_URL`
- `ESENZIAT_LOG_JSON`
- `ESENZIAT_LOG_LEVEL`
- `ESENZIAT_AUTH_SECRET`
- `ESENZIAT_ALLOWED_ORIGINS`
- `ESENZIAT_DEV_SESSION_BYPASS`
- `ESENZIAT_EMAIL_PROVIDER`
- `ESENZIAT_SMTP_URL`
- `ESENZIAT_SMS_PROVIDER`
- `ESENZIAT_WHATSAPP_PROVIDER`
- `ESENZIAT_PAYMENT_PROVIDER`
- `ESENZIAT_RAZORPAY_KEY_ID`
- `ESENZIAT_RAZORPAY_KEY_SECRET`
- `ESENZIAT_RAZORPAY_WEBHOOK_SECRET`
- `ESENZIAT_STORAGE_PROVIDER`
- `ESENZIAT_STORAGE_LOCAL_DIR`
- `DATABASE_URL`
- `PG_BIN_DIR`
- `ESENZIAT_PG_DATA_DIR`
- `ESENZIAT_RUN_DIR`
- `ESENZIAT_PG_LOG`
- `ESENZIAT_PG_LOG_MIN_LEVEL`
- `ESENZIAT_DB_PORT_MARKER`
- `ESENZIAT_APP_PORT_MARKER`
- `ESENZIAT_START_CMD`
- `ESENZIAT_AUTO_MIGRATE`
- `ESENZIAT_RUN_MIGRATIONS`
- `ESENZIAT_DATABASE_LOG_QUERIES`
- `ESENZIAT_FEATURE_DIGITAL_MENU`
- `ESENZIAT_API_URL`
- `ESENZIAT_PUBLIC_APP_URL`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `restaurant.orders.read`
- `restaurant.menu.read`
- `restaurant.inventory.read`
- `restaurant.pos.operate`

Consumed from other applications:

- `inventory.stock.read`
- `revenue.customers.read`

Published events:

- `restaurant.order.closed`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `pnpm -r --parallel --filter './frontend' --filter './backend' dev` |
| `npm run dev:server` | `pnpm --filter esenziat-server dev` |
| `npm run dev:web` | `pnpm --filter esenziat-web dev` |
| `npm run build` | `pnpm -r --filter './frontend' --filter './backend' --filter './packages/*' build` |
| `npm run build:server` | `pnpm --filter esenziat-server build` |
| `npm run build:web` | `pnpm --filter esenziat-web build` |
| `npm run typecheck` | `pnpm -r --parallel --filter './packages/*' --filter './frontend' --filter './backend' exec -- tsc --noEmit` |
| `npm run db:start` | `pnpm --filter @esenziat/db exec -- node bin/db-start.cjs` |
| `npm run db:migrate` | `node bin/db-migrate.js` |
| `npm run db:seed` | `pnpm --filter @esenziat/db exec -- node bin/db-seed.cjs` |
| `npm run db:reset-dev` | `pnpm --filter @esenziat/db exec -- node bin/db-reset-dev.cjs` |
| `npm run db:status` | `pnpm --filter @esenziat/db exec -- node bin/db-status.cjs` |
| `npm run start` | `pnpm --filter esenziat-server dev` |
| `npm run lint` | `pnpm -r --parallel --filter './packages/*' --filter './frontend' --filter './backend' exec -- eslint .` |
| `npm run test` | `pnpm -r --parallel --filter './packages/*' --filter './frontend' --filter './backend' exec -- vitest run` |
| `npm run test:server` | `pnpm --filter @esenziat/api test` |
| `npm run test:web` | `pnpm --filter esenziat-web test` |
| `npm run studio` | `pnpm --filter @esenziat/db exec -- node bin/db-studio.cjs` |
| `npm run prep:dev` | `pnpm install && pnpm db:migrate` |

## Known limitations

- Production authentication is incomplete: there is no production identity provider wired to the session verifier. This application is not production-ready.
- Uses pnpm filters per workspace; `pnpm install` was not executed, so build and typecheck results are pending.
- The local PostgreSQL bootstrap (`scripts/ensure-db.mjs`, `.postgres/`, `run/`) is development-only; a deployment must supply `ESENZIAT_DATABASE_URL`.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (postgresql); connection not exercised in this phase
- Authentication: session-cookie — production verifier incomplete (see docs/security/SECURITY_AUDIT.md)
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app restaurant-management`
