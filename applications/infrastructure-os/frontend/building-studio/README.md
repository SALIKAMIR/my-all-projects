# ESSENZIAT Building Studio

The engineering workspace of the ESSENZIAT Construction & Infrastructure OS:
drawing register, 2D drawing studio, CAD engine, 3D model studio, BIM
properties, quantity takeoff, component library and model revisions.

Building Studio is part of the main application. It is not a microservice, it
has no separate database and it uses the same API and records as the rest of
the platform.

## Folder structure

```
building-studio/
  src/
    index.ts                  public surface (the only import path for the app)
    core/contract.ts          integration contract with the main application
    workspace/                studio shell, tabs, internal navigation, fullscreen
    drawing-register/         drawing list / register pages
    drawing-studio/           2D canvas page, renderer, drawing geometry types
    cad/                      geometry kernel, commands, snapping, units,
                              architectural objects, clash detection, materials
    model-studio/             Three.js scene, building model construction, 3D page
    bim/                      BIM properties, revisions pages
    quantities/              quantity extraction rules and takeoff page
    component-library/        built-in component catalogue and library page
    styles/studio.css         bright studio token set and workspace chrome
    tests/                    studio unit tests
  docs/
    architecture.md
    integration-contract.md
    development.md
    packaging.md
  package.json                dependency manifest (peer dependencies)
  tsconfig.json               standalone typecheck configuration
```

## Entry points

- `src/index.ts` — the module's public exports.
- `src/workspace/EngineeringLayout.tsx` — the studio shell rendered by the main
  application for every `/drawings`, `/design` and `/engineering/*` route.
- `src/App` integration is `src/engineering/workspace-entry.tsx` in the main
  application.

## Main dependencies

Internal (shared with the main application, not copied into this module):

- `@/lib/api` — the shared HTTP client.
- `@/lib/format` — Indian number/date/quantity formatting.
- `@/components/ui/*` — primitives (button, table, tabs, overlay, toast).
- `@/store/auth` — permission checks for the current local workspace.
- `@/components/ProjectPicker` — project selector used by the register.
- `@/lib/navigation` — re-exports the studio's tab list for the application shell.

External: React, React Router, TanStack Query, three.js, lucide-react.

## Integration contract

See `docs/integration-contract.md` and `src/core/contract.ts`. The main
application owns routing, project selection, permissions, notifications and the
API client; the studio owns its workspace, viewport, tool and scene state.

## Commands

From the repository root:

```bash
npm run test:building-studio     # studio unit tests (vitest)
npm run build:building-studio    # standalone TypeScript build check
npm run package:building-studio  # clean ZIP of this module
npm run dev                      # run the whole application
```

## Known limitations

- The CAD/Three.js engines are not yet feature-complete; this module is an
  isolation and usability refactor, not an engineering-engine rewrite.
- 3D direct editing, IFC import/export and parametric constraints are out of
  scope for this phase.
- The studio relies on the main application's API for persistence.
