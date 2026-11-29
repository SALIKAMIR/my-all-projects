# ESSENZIAT Retail & Inventory OS

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `inventory-management` |
| Capability namespace | `inventory` |
| Version | 1.0.0 |
| Workspace | `applications/inventory-management` |
| Runtime | node-express |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | bearer-session |
| Database | sqlite |
| Integration status | `partial` |
| Files / dependencies | 108 files, 17 declared packages |

## Architecture

SQLite (node:sqlite) with an in-app integration_events table used for local cross-module event logging. No authenticated inbound API for other applications yet.

Warehouse stock (`product_warehouse`) is authoritative; `products.stock` is a maintained roll-up. `backend/lib/stock.js` owns every stock mutation and repairs legacy drift once at startup. Purchases, sales, transfers, returns and batches all resolve an active warehouse before changing stock.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/index.js`
- Database artefacts: database/migrations/ (0 entries), database/schemas/ (1 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

- `activity.js`
- `auth.js`
- `automation.js`
- `categories.js`
- `dashboard.js`
- `ecosystem-enterprise.js`
- `ecosystem.js`
- `expenses.js`
- `manufacturing.js`
- `movements.js`
- `organization.js`
- `products.js`
- `purchases.js`
- `reports.js`
- `sales.js`
- `settings.js`
- `suppliers.js`

## Database ownership

Scope `inventory-management` on sqlite (binding `NEXUS_DB_PATH`).

Owned tables:

- `products`
- `product_variants`
- `categories`
- `suppliers`
- `warehouses`
- `batches`
- `movements`
- `purchases`
- `purchase_items`
- `sales`
- `sale_items`
- `customers`
- `customer_invoices`
- `customer_payments`
- `returns`
- `return_items`
- `debit_notes`
- `expenses`
- `users`
- `user_sessions`
- `integration_events`
- `shared_notifications`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `NEXUS_API_PORT`
- `INVENTORY_SESSION_TTL_DAYS`
- `ALLOW_LOCAL_DEV_SESSION`
- `INVENTORY_ADMIN_USERNAME`
- `INVENTORY_ADMIN_EMAIL`
- `INVENTORY_ADMIN_PASSWORD`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `inventory.products.read`
- `inventory.stock.read`
- `inventory.suppliers.read`
- `inventory.warehouses.read`
- `inventory.purchases.read`

Consumed from other applications:

- `revenue.customers.read`

Published events:

- `inventory.stock.depleted`
- `inventory.purchase_order.created`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `partial`.

## Shared packages used

- `@essenziat/api-client`
- `@essenziat/common-utilities`
- `@essenziat/contracts`
- `@essenziat/types`

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `concurrently -k -n API,WEB -c cyan,magenta "node backend/index.js" "vite"` |
| `npm run dev:api` | `node backend/index.js` |
| `npm run dev:web` | `vite` |
| `npm run build` | `tsc --noEmit && vite build` |
| `npm run start` | `node backend/index.js` |
| `npm run test` | `node tests/run-api-tests.mjs && node frontend/src/lib/chart-utils.test.ts` |
| `npm run test:charts` | `node frontend/src/lib/chart-utils.test.ts` |
| `npm run preview` | `vite preview` |

## Known limitations

- Sessions are bearer tokens kept in browser localStorage; a strict CSP and XSS review are required before exposing the app to untrusted content.
- Local development can still bypass the login screen on loopback when the API runs outside production and `ALLOW_LOCAL_DEV_SESSION` is not `0`; keep it `0` in shared environments.
- `types.ts`, `glass.css`, `EcosystemHub.tsx` and `Dashboard.tsx` are split into focused modules; Dashboard tabs live under `frontend/src/pages/dashboard/`.
- No automated browser test covers the login form; the API auth suite covers admin-only routes, role validation, inventory entitlement, deactivation, session revocation, expired-session cleanup, password changes and login throttling against a throwaway SQLite database. The main admin and operator flows were also checked manually in a browser against an isolated preview database.
- Sales use FEFO batch allocation and reject expired batch stock. Unbatched warehouse stock is represented by an `AUTO-*` batch when first consumed; legacy returns fall back to that batch when no original allocation exists.
- Batch allocation and transaction rollback are covered by the batch integrity suite. Existing databases get the additive `sale_item_batches` and `return_item_batches` tables/indexes through the idempotent startup migration in `backend/db.js`.

## Status

- Frontend: source organised; `npm run build` passes (TypeScript + Vite)
- Backend: source organised; login and logout exercised against a throwaway SQLite database
- Database: schema/migrations present (sqlite); exercised by the API test suite
- Authentication: bearer-session — browser login, session restore, logout, role-based admin controls and operator entitlement enforced; API contract verified against a throwaway database
- Integration: declared only (`partial`)
- Export: ready — `node tooling/project-export/export.mjs --app inventory-management`
