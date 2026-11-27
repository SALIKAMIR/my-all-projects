# Building Studio workflow report

Date: 20 November 2026.

## Current workflow

1. Select or create a project.
2. Select or create a building.
3. Select or create a floor.
4. Open All Drawings, 2D Design or 3D Models independently.
5. Create or edit geometry.
6. Save.
7. Reopen and verify persistence.

## Independent creation

- 2D drawings can be created without an existing 3D model.
- 3D models can be created without an existing 2D drawing.
- Buildings and floors can be created before drawings or models exist.
- The component library can be browsed and previewed without a selected building.

## Context preservation

- Selected project is shared across Studio workspaces.
- Building and floor context is preserved where relevant.
- Switching project while a drawing is open leaves the drawing route.
- Unsaved work is not silently discarded by context switching.

## Empty states

- Missing project, building, floor, drawing and model states provide next actions.
- Dead-end navigation has been reduced in the Studio shell.

## Remaining work

- Complete 3D element editing and openings.
- Complete structural, electrical and plumbing domain modules.
- Expand showcase project geometry and verify all six independently.
- Add comprehensive workflow tests.
