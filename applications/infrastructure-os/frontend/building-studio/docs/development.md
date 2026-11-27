# Developing Building Studio

## Setup

Use the repository root. The studio is part of the same Vite/TypeScript project;
there is no separate install step.

```bash
npm install
npm run dev            # API + web
```

The studio requires the API (`server/`) for data. Open
`http://localhost:5173/drawings`.

## Typecheck

```bash
npm run build:building-studio   # tsc -p building-studio/tsconfig.json --noEmit
```

This compiles the module and its transitive application imports (shared UI,
API client, formatting) without building the whole app.

## Tests

```bash
npm run test:building-studio    # vitest run building-studio
```

The suite covers the geometry kernel, units, snapping, hosted openings, building
model conversion, quantity extraction, clash detection and component insertion.

## Conventions

- Pure geometry belongs in `cad/` and must stay framework-free.
- React state for the canvas lives in `drawing-studio/DesignStudioPage.tsx`; keep
  new tools as small functions in `cad/commands.ts` where possible.
- 3D resources must be disposed in `model-studio/model-scene.ts` cleanup paths.
- Do not import from the main application's feature folders; use `@/lib`,
  `@/components` or the studio's own modules.
- The canvas must never call `preventDefault` on a passive listener: wheel
  handling attaches natively with `{ passive: false }`.
