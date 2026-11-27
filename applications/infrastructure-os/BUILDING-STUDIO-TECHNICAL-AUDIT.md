# Building Studio Technical Audit

Date: 20 November 2026. Scope: live codebase in this workspace, including `building-studio/`, shared Express/PGlite backend, and main application integration.

## 1. Architecture

- Frontend: React 18, TypeScript, Vite.
- Backend: Express on `127.0.0.1:4000`, PGlite locally, PostgreSQL through `DATABASE_URL` in production.
- Building Studio is isolated under `building-studio/` and enters through `src/engineering/workspace-entry.tsx` and `@studio` aliasing.
- Shared contracts: `src/engineering/contracts.ts` and `building-studio/src/core/contract.ts`.
- Geometry core: `building-studio/src/cad/geometry-core.ts`, internal units are millimetres; display units are `mm`, `cm`, `m`, `ft`, `in`, and `ftin`.
- 2D rendering: `building-studio/src/drawing-studio/canvas-renderer.ts`.
- 3D rendering: `building-studio/src/model-studio/model-scene.ts`.
- Component library: `building-studio/src/component-library/`.

## 2. Database and project workflow

- Active DB: PGlite, 17 migrations.
- Earlier WAL corruption was repaired with a preserved snapshot and PostgreSQL 17.6 `pg_resetwal`; no records were reset.
- Project CRUD, building/floor/drawing creation, geometry save, model sync and restart persistence have been functionally verified.
- The QA project used for verification was archived after testing; its rows remain.
- Visible projects: 7.

## 3. 2D CAD engine

Strengths:
- Semantic geometry objects with IDs, types, points, layers, properties and engineering metadata.
- Canvas renderer has room, wall, door, window, stair, column, beam and slab representations.
- Layers, snapping, dimensions, commands and geometry core exist.
- Save/reload uses drawing geometry API.

Gaps:
- Many tools are declared but not all editing operations are fully implemented.
- Undo/redo needs broader verification.
- Room polygon editing is not yet a complete corner/edge workflow.
- Slab, stair, column and beam rendering needs visual verification at close zoom.
- Mixed ft-in input is now supported at the parser level, but not every numeric property input uses it yet.

## 4. 3D model engine

Strengths:
- Three.js viewport, hierarchy, camera presets, section clipping, materials and model sync.
- Walls, room floors, wardrobe and hosted door are persisted and render.

Gaps:
- Individual move/rotate/scale editing is not yet a complete workflow.
- True wall openings and advanced transparency/material editing need more work.
- Hierarchy counts must continue to be derived from persisted elements only.

## 5. Component library

Strengths:
- 29 built-in components across 11 categories.
- Interactive bright preview with background presets, camera presets, dimensions and materials.
- UI insertion now persists geometry and syncs the model.

Gaps:
- More architectural, structural, MEP, furniture, kitchen, bathroom and site components are needed.
- Custom component save/edit/delete and variants need broader verification.

## 6. Units

- Internal canonical unit: millimetres.
- Display units: mm, cm, m, ft, in, ftin.
- New `ftin` unit formats mixed feet and inches, including halves, quarters, eighths and sixteenths.
- Parser supports forms such as `8'`, `8'-6"`, `8' 6 1/2"`, `102"`, `8.5 ft`, `2600 mm`, `2.6 m`.
- Default drawing unit for new drawings is now `ftin`.
- Contract unit system changed from metric to feet-and-inches.

## 7. Terminology and UI

- Navigation and headers use clearer labels.
- Dark Studio and bright component preview are implemented.
- India-first financial formatting remains in place.

## 8. Remaining high-priority work

1. Complete professional 2D editing operations and verify at close zoom.
2. Complete 3D element editing, openings, transparency and materials.
3. Expand and verify the component library.
4. Implement architecture, structural, electrical and plumbing workspaces as separate modules.
5. Build and verify the six showcase projects with real geometry.
6. Add comprehensive functional tests for all workflows.
7. Produce the phase reports requested by the master prompt.
