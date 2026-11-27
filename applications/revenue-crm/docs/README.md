# ESSENZIAT Revenue OS / CRM

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `revenue-crm` |
| Capability namespace | `revenue` |
| Version | 0.1.0 |
| Workspace | `applications/revenue-crm` |
| Runtime | cloudflare-worker |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | freebuff-oidc |
| Database | cloudflare-d1 |
| Integration status | `local-only` |
| Files / dependencies | 82 files, 25 declared packages |

## Architecture

Tenant isolation is enforced with owner_sub scoping on every query. Sign in with Freebuff when configured; otherwise the API rejects unauthenticated requests.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/src/index.ts`
- Database artefacts: database/migrations/ (3 entries)
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

- `activities.ts`
- `ai.ts`
- `autoAndNotify.ts`
- `companies.ts`
- `contacts.ts`
- `deals.ts`
- `files.ts`
- `leads.ts`
- `reports.ts`
- `salesOps.ts`
- `tasks.ts`
- `team.ts`
- `workspace.ts`

## Database ownership

Scope `revenue-crm` on cloudflare-d1 (binding `DB`).

Owned tables:

- `leads`
- `contacts`
- `companies`
- `deals`
- `tasks`
- `activities`
- `invoices`
- `invoice_items`
- `payments`
- `quotations`
- `sales_orders`
- `files`

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

- `APP_ORIGIN`
- `FREEBUFF_CLIENT_ID`
- `FREEBUFF_ISSUER`
- `OPENAI_API_KEY`
- `GEMINI_API_KEY`

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `revenue.customers.read`
- `revenue.companies.read`
- `revenue.contacts.read`
- `revenue.deals.read`
- `revenue.invoices.read`

Consumed from other applications:

- `inventory.products.read`
- `hotel.guests.read`

Published events:

- `revenue.invoice.issued`
- `revenue.deal.won`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `vite` |
| `npm run build` | `vite build && node scripts/postbuild.mjs` |
| `npm run preview` | `vite preview` |
| `npm run test` | `vitest run` |
| `npm run typecheck` | `tsc --noEmit` |

## Known limitations

- Requires Freebuff OIDC to be configured; without it every API request is rejected (fails closed by design).
- Cloudflare D1 tests require a Wrangler environment; they were not executed in this phase.
- Single-line index files were left as-is; the Worker entry is small and split already by route module.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: schema/migrations present (cloudflare-d1); connection not exercised in this phase
- Authentication: freebuff-oidc — implemented, verified statically only
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app revenue-crm`
