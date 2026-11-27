# Development status

## Current verified state (20 November 2026)

This section supersedes the older checkpoints below. `PASS` means the action
was performed against the live API and the persisted row was read back.

- **Database recovery.** PGlite stopped with `PANIC: could not locate a valid
  checkpoint record`. The live directory was copied to
  `.data/pglite-pre-recovery-20261120-175228`, recovered with the PostgreSQL
  17.6 `pg_resetwal` binary, verified (17 migrations, 7 projects, 62 drawings,
  1,127 model elements), then swapped in. Failed and corrupt directories were
  preserved, not deleted. No tables, projects or drawings were reset.
- **Project CRUD and restart persistence — PASS.** Created `QA-180630` with
  Maharashtra / Pune / PIN 411045 / GSTIN, read it, patched its name and budget
  to ₹1.73 Cr, created a building, floor and drawing, then restarted the API.
  All fields and child records survived the restart.
- **Drawing geometry and model sync — PASS.** Saved a 7-object drawing (walls,
  rooms, wardrobe), synced it to 7 model elements, and read the wardrobe back as
  a rectangle with 1200 × 600 × 2100 mm. Inserted a 900 mm hosted door from the
  **Components** UI; the drawing became 8 objects and the model 8 elements with
  `synced:true`. This fixed a real bug where the library used `/drawings/...`
  instead of `drawings/...`, bypassing the API proxy and returning 404.
- **2D drawing — PASS (visual).** Room rectangles without `points` and openings
  without `points` now derive their geometry; A-100 renders rooms, door arcs and
  wall gaps instead of silently omitting them.
- **3D model — PASS (visual).** Project-mode viewport initialises after project
  loading; walls, room floors and the inserted wardrobe render (screenshot
  checked). Room floors also derive their rectangle when `points` is absent.
- **Component library and preview — PASS (visual).** 29 components across 11
  categories; the door preview is a real parametric Three.js door with frame,
  bright/configurable background, grid, ground, camera presets, dimensions and
  material controls. The main app and Studio shell stay dark.
- **Indian project form — PASS (inspection).** The live create-project dialog
  shows searchable country and state/UT controls, district, city, six-digit PIN,
  GSTIN, INR and lakh/crore budget inputs. Submission was verified through the
  API, not by clicking Create in this dialog.
- **Terminology — PASS.** Visible navigation and headers now use Building Studio,
  All Drawings, 2D Design, 3D Models, Building Model, Measurements, Components,
  Model Versions, Quantity Measurement, Work & Material List, Purchasing, Stock
  and Questions & Meetings. Routes and database names were not renamed.
- **Checks.** `npx tsc -p tsconfig.json --noEmit` → 0; `npx tsc -p
  building-studio/tsconfig.json --noEmit` → 0; `npx vitest run` → 68/68 passed;
  `npm run build` → passed (chunk-size warning only); `npm run
  build:building-studio` → passed.

The acceptance-test project `QA-180630` was archived after verification; its
project, building, floor, drawing and model rows remain in the database.

Not exercised end to end in this pass: clicking Create in the project dialog,
archive/restore from the UI, component-preview camera gestures, and drawing
autosave followed by a full page refresh. The A-100 drawing is 200 m wide, so
1 m symbols are only a few pixels at fit zoom; they were checked at that scale.

## India-first transformation (20 November 2026)

- Formatting is centralised in `src/lib/format.ts`: INR by default, `en-IN`
  digit grouping, lakh/crore shorthand, DD-MM-YYYY dates and Asia/Kolkata
  timestamps. Indian master data (states/UTs, GST slabs, financial year,
  metric units) lives in `src/lib/india.ts`.
- Server-side money maths is integer paise in `server/lib/india.ts`, with one
  GST split (CGST/SGST intra-state, IGST inter-state) used by the restatement.
  These helpers are calculators, not a statutory filing engine.
- Migration `016_india_localization.sql` adds GST fields, Indian address fields
  and makes INR / Asia/Kolkata the defaults. `017_showcase_localization.sql`
  records the showcase restatement so it can never run twice.
- The six showcase projects were re-rated against an Indian construction rate
  card (`server/db/showcase/localize-inr.ts`): BOQ amounts are quantity ×
  Indian rate, contract = BOQ + 18% GST, budget = BOQ + 5% contingency, and
  dependent demonstration documents were restated proportionally to the new
  contract value. Material, labour and plant rates were replaced with Indian
  rates. Total measured works: ₹4.39 billion across six projects.
- Existing records, migrations and the database were never reset; the
  restatement only touched `companies.is_sample` showcase rows.
- `Harbour Point Fitout (HPF-03)` is a pre-existing demo record and keeps its
  original figures; it is intentionally outside the showcase set.

## Building Studio isolation (20 November 2026)

- All engineering UI and CAD code now lives in `building-studio/`:
  `cad/`, `drawing-register/`, `drawing-studio/`, `model-studio/`, `bim/`,
  `quantities/`, `component-library/`, `workspace/`, `styles/`, `tests/`.
  `src/features/engineering` and `src/features/design` no longer exist.
- The application imports engineering pages only through
  `src/engineering/workspace-entry.tsx`; the alias `@studio` and the tsconfig
  path mapping define the boundary.
- Scripts: `npm run test:building-studio`, `npm run build:building-studio`,
  `npm run package:building-studio` (produces `building-studio-package.zip`).
- The studio shell uses a dark graphite/blue-charcoal token set scoped to
  `.studio-shell`; only the standalone 3D component preview is bright and
  configurable.
- Display units now include mixed feet and inches (`ftin`), with parser support
  for forms such as `8'-6"` and `8' 6 1/2"`; new drawings default to `ftin`. Fullscreen uses the native Fullscreen API with a layout-level
  fallback for embedded browsers that never settle the request.
- Drawing canvas: zoom is cursor-centred, pan works with middle mouse, Space +
  drag, Alt + drag, the pan tool and two-finger touch; wheel handling is a
  native non-passive listener, so the page no longer scrolls and the console
  warning is gone.

## Navigation and dashboard (20 November 2026)

- Seven workspace groups, 30 destinations, no duplicate routes. Inventory moved
  under Commercial, Quality & Safety is one entry, engineering has one entry.
- Chart axes use lakh/crore labels, tooltips use INR; dates are DD-MM-YYYY.


## Portfolio completion pass (20 November 2026)

- Six showcase projects were renamed to the requested identities (MHS-01, RYL-02, MDT-03, CRC-04, ATP-05, GFW-06) while preserving their IDs and existing records.
- Six showcase projects are loaded by an idempotent loader: `npm run db:seed:showcase`
  (`server/db/showcase/`). Marina Bay Residences and Al Rayyan Interchange already existed and were
  completed; Meridian Business Tower, Crescent Medical Centre, Atlas Logistics Park and Greenfield
  Urban Infrastructure were created. Every insert is guarded by a natural key, so re-running adds
  nothing and never deletes or overwrites records.
- `Harbour Point Fitout (HPF-03)` remains the earlier workspace record and is not part of the six.
- The PGlite store is single-writer: stop the API before running the loader, then restart it.
- Drawing → model synchronization now lives in `server/modules/engineering/model-sync.ts` and is used
  by both the API route and the showcase loader.
- Navigation is consolidated into seven workspaces with one destination per capability; the legacy
  `/viewer`, `/safety`, `/billing` and `/site/dpr` URLs redirect into their consolidated workspaces.
- Engineering capabilities share one tabbed studio shell (`EngineeringLayout`).


Last updated: 20 November 2026.

This document separates verified behaviour from written-but-unexercised behaviour. Nothing is marked tested unless it was run.

## Environment

- Windows, Node 24, npm 11.
- Database: PGlite at `.data/pglite`; migrations 001–017 applied; seven projects visible after the QA project was archived.
- API: `tsx watch server/index.ts` on `127.0.0.1:4000`.
- Web: Vite on `localhost:5173`, proxying `/api`.
- Login: removed. `GET /api/session` resolves the workspace without credentials.

## Checks performed

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc -p tsconfig.json --noEmit` | Passed, exit 0 (both main and Building Studio) |
| Unit tests | `npx vitest run` | 68 passed across 8 files |
| Production build | `npm run build` | Passed; bundle ~2.89 MB, only the chunk-size warning |
| Migrations | `GET /api/diagnostics` | 17 applied |
| Seed | `GET /api/projects` | 7 visible projects; QA test project archived |
| Login-free session | `GET /api/session` | 200 without cookies; `activeRole=company_owner`, 7 roles, 120 permissions |
| Role preview | `GET /api/session` with `x-demo-role: client` | Client identity and 4 permissions |
| Mutation without token | `POST /api/projects` | 201; no CSRF/session header required |
| Exports | `GET /api/exports/boq/:id.pdf`, `/inventory.xlsx`, `/tasks.xlsx` | 200, valid `%PDF` and XLSX (ZIP) payloads |
| BOQ → requisition | `POST /api/procurement/requisitions/from-boq` | 201, 8 lines, `REQ-2026-0001` (test record later removed) |
| DPR → schedule | `POST /api/site/dpr`, verify with a linked task | 201, verified; task progress updated via `GREATEST` |
| Automation | `GET /api/automation`, `POST /api/automation/run-due` | 200; rule evaluated, correctly not due, scheduler status returned |
| Backup restore | export → `POST /api/workspace/backup/restore` | 200; 213 rows skipped as already present, 0 errors, no deletion |
| Browser | Dashboard, Analytics, Projects, CAD studio, 3D viewer, Procurement | Rendered; no application console errors |
| Visual system | `index.html`, five viewports (1920×1080, 1600×900, 1366×768, 834×1112, 390×844) | No horizontal page overflow; charts and cards reflow; sidebar becomes off-canvas below 1024 px |
| Appearance | Header panel → accent, ambient, density, motion, palette, drawing defaults | Each control changes the live DOM (`data-accent`, `data-ambient`, `data-density`, `data-motion`) and persists to `localStorage` |
| Banned wording | Text scan of rendered pages | No "Demo Mode", "Sample Workspace", "Sample data", "Placeholder", "Development Notice" or "Fake Analytics" in the interface |

## Browser verification detail

- The app opened at `/` without a login screen.
- Router navigation loaded `/projects`, `/design`, `/boq`, `/site`, `/procurement`, `/inventory`, `/finance`, `/quality`, `/approvals`, `/documents`, `/analytics`, `/reports`, `/automation`, `/assistant`, `/client-portal`, `/settings/backup`; all module bundles and API calls returned 200.
- Gantt, CAD studio (`canvas` 900×560, 10 objects, 104.3 m²) and the 3D viewer (`canvas` present) were inspected.
- A crash in `GanttPage` (`RangeError: Invalid time value`) was traced to `addDays` receiving PostgreSQL timestamps. `addDays`/`daysBetween` now normalise to the first 10 characters; a regression test was added. The Gantt then rendered cleanly.

## Implemented and verified

- Login-free workspace, role preview, host binding and public-exposure refusal.
- Schema migrations 001–012, seeds, company isolation, permission checks, audit.
- Schedule date propagation, cycles and critical path (unit-tested).
- BOQ formulas, totals and CSV parsing (unit-tested); XLSX import endpoint.
- PDF and XLSX generation with real file signatures.
- BOQ-derived requisition, DPR task-progress propagation.
- Database-backed automation scheduler with daily deduplication.
- Validated additive restore with `RESTORE` confirmation and skip reporting.

## Visual system

- Tokens live in `src/index.css`: seven colour families (graphite, blue, teal, amber, violet, emerald, coral), semantic surfaces and text, hairline borders, a 4–64 px spacing rhythm, radii, motion keyframes and density overrides. Components consume tokens and the `panel` surface rather than raw hex values.
- Workspace identity is data-attribute driven. `html[data-module]` sets `--accent`, `--accent-2`, `--accent-soft` and the ambient atmosphere; `src/lib/theme.ts` maps routes to the nine workspaces and provides the chart palettes and semantic series colours.
- Ambient backgrounds are layered: a fixed `.app-ambient` wash with module-tinted radial gradients plus a technical grid, tuned by `data-ambient` (subtle / balanced / vivid).
- `html[data-density]` compresses table padding, panel radii and page padding; `html[data-motion]` removes animation and hover transforms for reduced motion.
- Engineering drawing colours are deliberately independent of the interface theme: `AppearancePanel` stores `drawingColor` and `canvasColor`, the studio applies them to new objects and the canvas, and `ColorField` edits per-object colour with HEX/RGB/HSL, opacity and saved presets.
- Appearance preferences persist under the `ess.appearance` localStorage key and are applied in `src/main.tsx` before the first render.

## Implemented but not runtime-exercised

- Interactive CAD pointer workflows (drawing, snapping, dragging, revisions, comparison, PDF print) — the studio loaded with existing geometry; new drawing was not performed.
- Gantt drag, resize, dependency creation, baseline and undo/redo interactions.
- Creating/editing projects and tasks through the UI.
- Procurement chain approval → PO → goods receipt → stock movement, and stock adjustments.
- Invoice creation and payment through the UI (payment idempotency was added but not exercised with two identical keys).
- Document upload/download and annotations.
- Approval decisions, messages posting, RFI workflow.
- XLSX import (client button + server endpoint) with a real workbook.
- Offline queue capture and synchronization.
- Backup restore that actually inserts missing rows (the test restored an unchanged backup, so all rows were skipped by design).
- Client role preview rendering every page (only the session endpoint was checked).
- Interactive CAD drawing/editing was not re-driven after the restyle; the studio loads, renders and exposes its toolbar, but new geometry was not drawn.

## Not implemented

- Sign-in, registration, password reset, sessions and logout (removed by request; migrations are retained).
- CAD circle/arc tools, grouping, rotate/move handles; wall opening subtraction in 3D.
- IFC/DWG import or BIM authoring.
- In-browser PDF.js workspace (the browser viewer and annotation sidecar are used).
- Real-time WebSocket/SSE updates; messages poll every 15 seconds.
- Destructive database replacement in-app (restore is additive).
- External email delivery (SMTP unconfigured); notifications are stored only.
- AI streaming and tool execution.
- Playwright/E2E suite, accessibility and load testing.

## Blocked externally

- **AI completions** — no provider key. Status honestly reports `configured:false`.
- **Email** — no SMTP host configured.

## Incidents

0. **Chart cards collapsed on single-column layouts.** `ChartCard` used `flex-1` for its plot area, so a flex-basis of 0 overrode the explicit height whenever the parent had no fixed height. Fixed by giving the plot area `flex-none` outside fullscreen; chart entry animation was also disabled so bars, areas and slices render immediately.
1. **PGlite corruption (twice).** Running a second Node script against `.data/pglite` while the API held the directory aborted the WASM backend. The second incident left an invalid WAL checkpoint (`PANIC: could not locate a valid checkpoint record`). Recovery on 20 November 2026 preserved a snapshot, used PostgreSQL 17.6 `pg_resetwal`, verified all 17 migrations and the existing records, then swapped the recovered directory back. Real project and drawing data was preserved; nothing was reseeded. Do not run maintenance scripts against the live PGlite directory.
2. **Vite proxy connected to port 0.** The runner exports `PORT=0`; `vite.config.ts` now validates the value and falls back to 4000.
3. **Gantt crash on timestamp dates.** Fixed by normalising date strings; regression test added.
4. **Analytics cash-flow parameter mismatch** (earlier session) — fixed.
5. **Collaboration permission mismatch** (earlier session) — fixed by using document permissions.

## Known limitations

- `boqs` has no human-readable number; BOQ PDF/Excel filenames use the id prefix and revision.
- Stock balances use a composite primary key, so restore relies on `ON CONFLICT DO NOTHING` rather than id matching.
- The first project in seed order (HPF-03) has no tasks or drawings by design.
- Charts plot recorded records only. With one month of payments the cash-flow series is a single point, so it renders as points rather than a filled area.
- The interface theme is dark-only; there is no light mode.
- Client bundle is not code-split.
- The automation scheduler is in-process; it does not run when the API is stopped.

## Suggested next steps

1. Perform one full commercial cycle in the UI (BOQ → requisition → PO → GRN → stock → invoice → payment).
2. Exercise CAD drawing/save/reload and the offline queue with the network toggled.
3. Run the scheduler against a rule that is actually due and inspect notifications.
4. Add a Playwright suite for the flows above.
5. Configure PostgreSQL and an AI key, then repeat the smoke checks in production mode.
