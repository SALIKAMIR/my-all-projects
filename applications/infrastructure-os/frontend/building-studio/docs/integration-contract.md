# Integration contract

The main application provides context; the studio provides an engineering
workspace. Neither duplicates the other's responsibilities.

## Context object

```ts
interface BuildingStudioContext {
  projectId?: string;
  buildingId?: string;
  drawingId?: string;
  locale: string;            // 'en-IN'
  currency: string;          // 'INR'
  unitSystem: 'metric';
  permissions?: string[];
  onExit: () => void;
}
```

`src/engineering/contracts.ts` builds this object from the application's current
project selection. The studio currently receives the same information through
route parameters (project id in the query string, drawing id in the path) and
through the shared auth store for permissions.

## What the application owns

- Route table and URL compatibility (legacy `/viewer`, `/engineering` redirects).
- Global navigation, breadcrumbs, notifications, role preview.
- Shared API client configuration and error envelope handling.
- Project selection (`ProjectPicker`).

## What the studio owns

- Workspace shell, internal tabs and fullscreen.
- Canvas viewport (zoom, pan, fit, reset), tools, snapping, layers, selection.
- 3D scene, camera, material and lighting lifecycle.
- Engineering-specific formatting of measurements and quantities.

## API dependencies

| Capability | Endpoint |
|---|---|
| Drawing detail, versions, comments | `/api/drawings/:id`, `/api/drawings/:id/versions`, `/api/drawings/:id/comments` |
| Drawing save | `PUT /api/drawings/:id/native` |
| Drawing export | `GET /api/drawings/:id/export.svg` |
| Model sync | `POST /api/engineering/sync` |
| Model elements | `GET /api/engineering/elements?drawingId=` |
| Revisions | `/api/engineering/revisions`, `/api/engineering/revisions/:id` |
| Quantities | `/api/engineering/drawings/:id/quantities` |
| Component catalogue | `/api/engineering/components` |
| Projects / buildings / floors | `/api/projects`, `/api/buildings`, `/api/floors` |

## Error handling

The studio uses the application's `errorMessage()` helper and inline error
surfaces; it never shows raw server payloads. Failed saves leave the drawing
dirty and surface a message on the page.
