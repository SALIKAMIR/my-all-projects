# Modules

Every navigation entry opens an implemented page. There is no sign-in: the workspace loads directly, and the header role menu previews an operational role. This guide states what each page reads, what it can change, and where its limits are.

## Command Center

**Executive Dashboard** (`/`) — portfolio KPIs, budget vs committed by project, status and health mix, cash flow from payments, upcoming milestones, critical risks, pending approvals, material shortages, inspection pipeline. Widgets can be hidden and reordered; layout persists in the browser. Date range filters the cash-flow series. Export produces the underlying JSON; print uses the browser's print layout. Financial widgets are hidden for client accounts.

**Project Portfolio** (`/projects`) — searchable, filterable cards with health, progress, budget, planned completion and open NCRs. Creating a project validates a unique code and requires name + code.

**Project detail** (`/projects/:id`) — tabs for overview, tasks, milestones, risks, issues, team, drawings, activity and settings. Status changes are validated against the lifecycle server-side. Duplicate copies phases and membership. Archive soft-deletes and retains records.

**My Workspace** (`/workspace`) — the signed-in user's open tasks, approvals waiting on them, upcoming milestones, recent documents, projects and notifications.

**Notifications** (`/notifications`) — server-side feed with mark-read and mark-all-read.

## Project Management

**Planning & Scheduling** (`/schedule`) — project-scoped task register with average progress, overdue count, dependency count and critical-path chips.

**Gantt Timeline** (`/schedule/gantt`, `/projects/:id/gantt`) — day/week/month zoom, phase grouping and collapse, drag to move, drag the right edge to resize, dependency curves, today marker, baseline bars, critical-path outline, keyboard nudging (arrow keys), undo/redo of schedule moves, link creation with type and lag (cycles rejected server-side), baseline capture, task create/edit/delete. Saving dates propagates constraints to successors through the tested schedule service.

**Milestones** (`/schedule/milestones`) and **Resource planning** (`/schedule/resources`) — metadata-driven registers.

## Engineering Studio

**Design Studio** (`/design`) — drawing register per project with discipline, scale, revision, status and version count; create from templates; SVG export; archive.

**Drawing editor** (`/design/:id`) — canvas CAD: select, wall, line, rectangle, room, polygon, door, window, column, dimension, text and measure tools; layers with visibility/lock/add; snapping with configurable grid; object property editing; delete; undo/redo; save geometry JSON; issue immutable revisions; comparison overlay against a revision; page-anchored comments with resolve; SVG download and print-to-PDF; area totals.

**3D Building Viewer** (`/viewer`) — three.js extrusion of walls and floor plates from the selected drawing, orbit/zoom, adjustable wall height, grid toggle. Openings are not subtracted.

**Drawing Management** (`/drawings`) — the same register as the studio entry point.

**Quantity Take-off** (`/takeoff`) — measurements with kind/value/unit, totals, and one-click attachment to a BOQ item using the measured quantity.

**BOQ & Estimation** (`/boq`, `/boq/:id`) — BOQ list and editor: formula-driven quantities, per-item tax, server totals, inline validation, CSV/XLSX import, CSV/XLSX/PDF export, recalculation, approval locking and revision creation. Approved BOQs are read-only until revised. **Raise requisition** turns priced BOQ lines into a submitted purchase requisition.

## Site Operations

**Site Dashboard** (`/site`, `/site/dpr`) — daily reports with labour and plant returns, an optional linked task and progress percentage; supervisor verification writes that progress into the schedule (never backwards); aggregated labour and equipment series; safety and inspection counts. Reports can be saved to IndexedDB while offline and synced later through the idempotent batch endpoint, and each report exports to PDF.

**Site Diary**, **Labour Management** (`/labour`), **Equipment Management** (`/equipment`) — registers over `site-diaries`, `workers`/`attendance`, `equipment`/usage/maintenance.

**Inspections** (`/quality`) and **Safety** (`/safety`) — the quality workspace: inspection scheduling with templates, pass/fail completion, NCRs, corrective actions, safety records and incidents.

## Commercial

**Procurement** (`/procurement`) — committed value, open requisitions and pending approvals; requisition creation with line items; approval; conversion to a purchase order with awarded supplier; PO approval and issue; suppliers and quotations.

**Inventory** (`/inventory`) — stock positions with reorder warnings, warehouse summary, movement history with balance-after, and a reasoned stock adjustment form. All movements go through the negative-stock guard.

**Finance** (`/finance`) and **Billing** (`/billing`) — budget/actual/receivables/payables, cost-code variance, cash position, invoices with lifecycle actions, payment recording capped at the outstanding balance, contracts and variations, expenses.

**Suppliers / Contractors / Contracts** (`/resources/…`) — registers.

## Collaboration

**Client Portal** (`/client-portal`) — read-only project view for client accounts: status, certified progress, milestones, approved drawings, shared documents. Server-side filtering hides internal records.

**Documents** (`/documents`) — versioned documents, file upload, PDF preview in an iframe, version switching, page-anchored annotations.

**RFI** (`/rfis`), **Meetings** (`/meetings`), **Messages** (`/messages`) — registers plus a threaded discussion interface with posting, 15-second refresh and conversation list.

**Approvals** (`/approvals`) — pending/approved/rejected filters, sequential step chains, decision with comment (only the current approver or a role manager may decide), cancellation.

## Intelligence

**Analytics** (`/analytics`) — budget vs committed, cash flow, health distribution, inspection outcomes and a project comparison table, with period and project filters.

**Reports** (`/reports`) — parameterised SQL reports, project filter, CSV export, row count and generation timestamp.

**Workflow Automation** (`/automation`) — rule list, activation state, execution counts, manual run, and **Run due rules** for the database-backed scheduler (one execution per rule per day). Supported triggers include overdue tasks/milestones/invoices, failed inspections, pending approvals, low stock, overdue corrective actions and submitted DPRs.

**AI Assistant** (`/assistant`) — grounded chat with project scope, conversation history, citation labels, configuration diagnostics, connection test and encrypted key setup.

## Administration

**Company Settings** (`/settings/company`) — identity, registration, tax, contact, address, currency and timezone; sample-data notice.

**Users & Roles** (`/settings/users`) — membership list, role reassignment, suspend/reactivate, invitations.

**Permissions** (`/settings/roles`) — role cards with permission counts and member counts. System roles are protected.

**Integrations** (`/settings/integrations`) — environment status (storage, SMTP, AI key) and integration enable/disable. Secrets cannot be stored in integration config by design.

**Audit Logs** (`/settings/audit`) — searchable, filterable, paginated audit trail with actor, entity, project and IP.

**Backup & Recovery** (`/settings/backup`) — company-scoped JSON export with table counts, applied migrations, and a validated restore panel (type `RESTORE`) that inserts missing rows and reports skipped rows without deleting anything.


## Register pages

`/resources/:key` renders any registry definition: search, status filter, sorting, pagination, creation, edit, read-only detail, delete with confirmation, reference lookups. Resources that encode business rules are read-only there and are edited from their dedicated workspace.
