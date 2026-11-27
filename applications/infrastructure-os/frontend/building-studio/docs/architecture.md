# Building Studio architecture

## Layers

```
app shell (main application)
   └── src/engineering/workspace-entry.tsx     integration boundary
         └── building-studio/src/index.ts      public module surface
               ├── workspace/                  shell, tabs, fullscreen
               ├── drawing-register/           register and drawing index pages
               ├── drawing-studio/             2D canvas page + renderer
               ├── cad/                        geometry kernel and commands
               ├── model-studio/               3D scene and building model
               ├── bim/                        properties, revisions
               ├── quantities/                 takeoff rules and page
               ├── component-library/          catalogue and library page
               └── styles/studio.css           light workspace tokens
```

## Data flow

1. The main application routes `/drawings`, `/design/:id` and `/engineering/*`
   into `EngineeringLayout` + a studio page.
2. Pages read and write the shared backend through `@/lib/api`:
   drawings, layers, versions, comments, model elements, revisions and
   quantities all live in the main database.
3. Drawing geometry is the authoritative 2D record (`drawings.native_data`).
   `POST /api/engineering/sync` converts that geometry into model elements
   using `server/modules/engineering/model-sync.ts`; the studio never
   duplicates that logic.
4. Quantities are derived from the same geometry via `quantities/quantities.ts`
   and persisted through the engineering module.

## Boundaries

- The CAD kernel (`cad/`) is pure TypeScript with no React or network access.
- `drawing-studio/` owns canvas state: view transform, tools, selection,
  layers, snapping and undo history.
- `model-studio/` owns the Three.js scene and its lifecycle; every renderer,
  control and listener is disposed on unmount.
- `workspace/` owns only shell chrome: tabs, fullscreen and exit.
- Nothing inside `building-studio/` imports from `src/features/engineering` or
  `src/features/design` because those folders no longer exist.

## Deliberate non-goals

No second API client, no separate database, no microservice, no re-implemented
geometry sync and no CAD/Three.js rewrite in this phase.
