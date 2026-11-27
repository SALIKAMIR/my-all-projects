# Branchwork Team Management

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `team-management` |
| Capability namespace | `team` |
| Version | 0.1.0 |
| Workspace | `applications/team-management` |
| Runtime | cloudflare-worker |
| API base path | `/api` |
| Health path | `/api/health` |
| Authentication | none-public-forms |
| Database | none |
| Integration status | `local-only` |
| Files / dependencies | 87 files, 18 declared packages |

## Architecture

Public marketing/portal Worker. Form posts are validated and acknowledged; nothing is persisted yet, so no cross-application data flows exist.

- Frontend source: `frontend/` — entry `frontend/src/main.tsx`
- Backend source: `backend/` — entry `backend/src/index.ts`
- Database artefacts: none
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

No route modules were found in the standard locations; see the backend entry point.

## Database ownership

Scope `team-management` on none.

Owned tables:

- none

No other application reads or writes these tables. Cross-application data must go through
this application's authenticated API (see `docs/integrations/INTEGRATION_REGISTRY.md`).

## Environment variables

No runtime environment variables are required.

Copy `config/env.example` to a local, git-ignored environment file and fill in your own
values. Never commit real values.

## Integration capabilities

Served to other applications:

- `team.leads.capture`
- `team.demo.request`
- `team.content.read`

Consumed from other applications:

- none

Published events:

- `team.lead.captured`

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

- `@essenziat/common-utilities`
- `@essenziat/contracts`
- `@essenziat/validation`

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `vite --host 0.0.0.0` |
| `npm run build` | `vite build && node scripts/postbuild.mjs` |
| `npm run preview` | `vite preview` |
| `npm run typecheck` | `tsc --noEmit` |

## Known limitations

- Form submissions are validated and acknowledged but never persisted: the Worker has no database binding.
- No automated tests exist for the Worker routes.
- Build and dependency install were not executed in this phase (dependencies are not installed in the tree).

## Status

- Frontend: source organised; build not executed in this phase
- Backend: source organised; build not executed in this phase
- Database: no persistence by design
- Authentication: public endpoints only; no accounts
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app team-management`
