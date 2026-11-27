# PRORETAIL Shopping Web

> Generated from the repository by `tooling/scripts/generate-app-docs.mjs`. Application-specific
> limitations are maintained by hand in that script; everything else is read from the tree.

| | |
| --- | --- |
| Application id | `shopping-web` |
| Capability namespace | `shopping` |
| Version | 1.0.0 |
| Workspace | `applications/shopping-web` |
| Runtime | vite-spa |
| API base path | none |
| Health path | none |
| Authentication | none-storefront |
| Database | none |
| Integration status | `local-only` |
| Files / dependencies | 27 files, 11 declared packages |

## Architecture

Static storefront and 3D showroom with no backend. Orders and cart are not implemented server-side.

- Frontend source: `frontend/` — entry `frontend/src/main.jsx`
- Backend source: `backend/` — entry `none`
- Database artefacts: none
- Tests: `tests/` and colocated `*.test.*` files
- Configuration: `config/env.example`

## API routes

No route modules were found in the standard locations; see the backend entry point.

## Database ownership

Scope `shopping-web` on none.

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

- `shopping.catalog.browse`
- `shopping.showroom.browse`

Consumed from other applications:

- none

Published events:

- none

These are declared contracts. No cross-application call is implemented yet, so the registry
reports `local-only`.

## Shared packages used

None yet. The packages this application could adopt are listed in `docs/architecture/PROJECT_DEPENDENCY_MAP.md`.

## Commands

| Command | Effect |
| --- | --- |
| `npm run dev` | `vite --host 127.0.0.1` |
| `npm run build` | `vite build` |
| `npm run preview` | `vite preview --host 127.0.0.1` |

## Known limitations

- Browser-only storefront: no backend, no persistence, no orders or cart server-side.
- `App.jsx` (~3.3k lines) and `index.css` (~9.1k lines) were deliberately not split: the storefront is a single composed scene and splitting it would be a rewrite, not a refactor.
- No automated tests exist.

## Status

- Frontend: source organised; build not executed in this phase
- Backend: not present (this application has no such layer)
- Database: no persistence by design
- Authentication: none (static storefront)
- Integration: declared only (`local-only`)
- Export: ready — `node tooling/project-export/export.mjs --app shopping-web`
