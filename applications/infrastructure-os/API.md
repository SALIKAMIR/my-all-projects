# API

Base URL: `http://localhost:4000/api` (development). The Vite proxy exposes the same paths on port 5173.

## Conventions

- JSON in, JSON out. File uploads use `multipart/form-data` (`POST /api/documents/:id/versions`).
- No authentication: the API resolves the local workspace for every request.
- The optional `x-demo-role` header previews another operational role (for example `client`, `site_engineer`). It is not a security control.
- Cross-origin state-changing requests are rejected by the origin guard.
- Errors use `{ "error": { "code", "message", "details" } }`. Validation failures return `400` with `details` as an array of `{ path, message }`.
- Lists accept `page`, `limit`, `q`, `sort`, `dir` and resource-specific filters.
- Permissions are enforced per route; a missing permission returns `403` with the permission key in the message.

## Workspace session

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/session` | Local workspace, previewed role, available roles, permissions, scheduler-safe notices |

The retired endpoints `/auth/login`, `/auth/register`, `/auth/logout`, `/auth/forgot-password` and `/auth/reset-password` are no longer mounted.

## Resource engine

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/resources` | Catalogue of accessible resource definitions |
| GET | `/resources/:key` | Paginated list with resolved reference labels |
| POST | `/resources/:key` | Create (server-side validation and audit) |
| PATCH | `/resources/:key/:id` | Update |
| DELETE | `/resources/:key/:id` | Delete or soft-delete |

Keys include `phases`, `milestones`, `tasks`, `risks`, `issues`, `resources`, `buildings`, `floors`, `rooms`, `drawings`, `measurements`, `design-revisions`, `cost-codes`, `budgets`, `boqs`, `estimates`, `contracts`, `variation-orders`, `expenses`, `invoices`, `payments`, `material-items`, `suppliers`, `warehouses`, `supplier-quotations`, `purchase-requisitions`, `purchase-orders`, `stock-balances`, `stock-transactions`, `material-transfers`, `material-consumption`, `sites`, `site-diaries`, `site-instructions`, `workers`, `attendance`, `contractors`, `work-orders`, `equipment`, `equipment-assignments`, `equipment-usage`, `maintenance`, `inspection-templates`, `inspections`, `ncrs`, `corrective-actions`, `safety-records`, `incidents`, `documents`, `rfis`, `approvals`, `comments`, `threads`, `messages`, `announcements`, `meetings`, `client-access`, `integrations`, `automation-rules`, `audit-logs`, `report-definitions`, `project-templates`.

## Projects & schedule

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/projects` | Portfolio with rolled-up KPIs |
| POST | `/projects` | Create project |
| GET | `/projects/:id` | Project, phases, milestones, tasks, risks, issues, members, drawings, approvals, activity |
| PATCH | `/projects/:id` | Update (lifecycle transitions validated) |
| DELETE | `/projects/:id` | Archive |
| POST | `/projects/:id/duplicate` | Copy phases and membership |
| GET | `/projects/:id/schedule` | Tasks, dependencies, baselines, critical path, cycle flag |
| POST | `/projects/:id/tasks` | Create task |
| PATCH | `/projects/:id/tasks/:taskId` | Update task, recalculate downstream dates |
| DELETE | `/projects/:id/tasks/:taskId` | Soft-delete task |
| POST/DELETE | `/projects/:id/dependencies[/:dependencyId]` | Create link (cycle-checked) / remove |
| POST | `/projects/:id/baselines` | Capture immutable baseline snapshot |

## Engineering

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/drawings?projectId=` | Register (clients see approved only) |
| POST | `/drawings` | Create from template |
| GET | `/drawings/:id` | Drawing, versions, comments, annotations, capabilities |
| PATCH | `/drawings/:id` | Metadata/status |
| PUT | `/drawings/:id/geometry` | Replace geometry JSON and layers |
| POST | `/drawings/:id/versions` | Issue immutable revision |
| GET | `/drawings/:id/compare?versionId=` | Current vs revision geometry |
| POST | `/drawings/:id/comments[/:commentId/resolve]` | Comment workflow |
| GET | `/drawings/:id/export.svg` | Server-rendered SVG download |

## Commercial

| Method | Path | Purpose |
| --- | --- | --- |
| GET/POST | `/boqs` | List / create |
| GET | `/boqs/:id` | BOQ, items, estimates, capabilities |
| PATCH | `/boqs/:id` | Header edits |
| POST | `/boqs/:id/items` | Add item (formula computed) |
| PATCH/DELETE | `/boqs/:id/items/:itemId` | Update / delete with recalculation |
| POST | `/boqs/:id/items/from-measurement` | Attach a take-off measurement as a priced item |
| POST | `/boqs/:id/import` | CSV import |
| POST | `/boqs/:id/import-xlsx` | XLSX import (multipart `file`) |
| POST | `/boqs/:id/recalculate` | Recompute totals |
| POST | `/boqs/:id/approve` | Lock and approve |
| POST | `/boqs/:id/revise` | Create next revision |
| GET | `/boqs/:id/export.csv` | CSV export |
| GET | `/finance/overview?projectId=` | Summary, invoices, expenses, budgets, cost codes, variance, contracts, variations, cash flow |
| POST | `/finance/invoices` | Create invoice with lines |
| POST | `/finance/invoices/:id/transition` | Status transition |
| POST | `/finance/invoices/:id/payments` | Record payment (cannot exceed outstanding) |
| POST | `/finance/payments/:id/reverse` | Reverse with reason |

## Procurement, inventory, site

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/procurement/overview?projectId=` | Orders, requisitions, suppliers, quotations, committed value |
| POST | `/procurement/requisitions` | Raise requisition |
| POST | `/procurement/requisitions/:id/approve` | Approve |
| POST | `/procurement/requisitions/:id/convert` | Create purchase order |
| POST | `/procurement/requisitions/from-boq` | Raise a requisition from BOQ items |
| POST | `/procurement/orders`, `/orders/:id/approve`, `/orders/:id/send` | PO lifecycle |
| GET | `/inventory/overview` | Items, warehouses, recent movements, valuation |
| GET | `/inventory/balances` | Stock balances |
| POST | `/inventory/receipts` | Goods receipt from PO lines |
| POST | `/inventory/consumption` | Issue stock to a project |
| POST | `/inventory/transfers` | Move stock between warehouses |
| POST | `/inventory/adjustments` | Adjustment with mandatory reason |
| GET | `/site/overview?projectId=` | Reports, sites, labour, equipment, safety, inspections |
| GET | `/site/dpr[/:id]` | Daily reports and detail |
| POST | `/site/dpr` | Submit report |
| POST | `/site/dpr/sync` | Idempotent batch sync (offline queue) |
| POST | `/site/dpr/:id/verify` | Supervisor decision |
| GET | `/site/labour-summary` | Aggregated attendance |

## Quality, collaboration, governance

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/quality/overview?projectId=` | Inspections, NCRs, actions, templates, safety, incidents |
| POST | `/quality/inspections` | Schedule inspection |
| GET | `/quality/inspections/:id` | Detail with results |
| POST | `/quality/inspections/:id/results` | Record checklist results |
| POST | `/quality/inspections/:id/complete` | Complete with pass/fail |
| GET/POST | `/documents?projectId=` | Document register / create record |
| POST | `/documents/:id/versions` | Upload version (multipart) |
| GET | `/documents/:id/versions[/:versionId/file]` | Version list / file download |
| GET/POST | `/documents/:id/annotations` | Annotation sidecar |
| GET | `/collaboration/threads?projectId=` | Threads with counts |
| POST | `/collaboration/threads` | Start thread |
| GET/POST | `/collaboration/threads/:id/messages` | Read / post messages |
| GET/POST | `/approvals` | List / request approval with steps |
| POST | `/approvals/:id/decision` | Approve or reject current step |
| POST | `/approvals/:id/cancel` | Cancel request |

## Exports

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/exports/boq/:id.xlsx` | BOQ workbook |
| GET | `/exports/boq/:id.pdf` | BOQ PDF |
| GET | `/exports/invoice/:id.pdf` | Invoice PDF |
| GET | `/exports/dpr/:id.pdf` | Daily report PDF |
| GET | `/exports/purchase-order/:id.pdf` | Purchase order PDF |
| GET | `/exports/inventory.xlsx` | Stock balances |
| GET | `/exports/procurement.xlsx` | POs and requisitions |
| GET | `/exports/tasks.xlsx?projectId=` | Task register |
| GET | `/exports/finance.xlsx?projectId=` | Invoices and payments |
| POST | `/workspace/backup/restore` | Validated additive restore (`confirmation: "RESTORE"`) |
| POST | `/automation/run-due` | Evaluate enabled scheduler rules now |

## Intelligence, administration

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/analytics/dashboard` | Portfolio or project KPIs and series (`projectId`, `from`, `to`) |
| GET | `/analytics/projects/:id/trend` | Project trend |
| GET | `/reports` | Report catalogue |
| GET | `/reports/:key?format=csv` | Run report or export CSV |
| GET | `/ai/status`, POST `/ai/test` | Runtime configuration and diagnostics |
| PUT | `/ai/settings` | Store encrypted provider settings |
| GET | `/ai/conversations[/:id]` | Conversation history |
| POST | `/ai/chat` | Grounded completion |
| POST | `/ai/suggestions` | Project-specific prompts |
| GET | `/automation` | Rules and executions |
| POST | `/automation/rules/:id/run` | Execute a rule |
| GET | `/companies/current`, PATCH same | Company profile |
| GET | `/companies/directory` | Member directory for pickers |
| GET | `/companies/members`, PATCH `/:id` | Membership administration |
| GET/POST | `/companies/roles` | Roles and permissions |
| GET/POST | `/companies/invitations` | Invitations |
| GET | `/companies/audit` | Paginated audit trail |
| GET | `/integrations`, PATCH `/:id` | Integration status and enable/config |
| GET | `/workspace` | Personal workspace aggregate |
| GET | `/workspace/backup/info`, `/backup/export` | Backup inspection and export |
| GET | `/notifications`, POST `/:id/read`, `/read-all` | Notification feed |
| GET | `/search?q=` | Cross-entity search |
| GET | `/health` | Liveness and database engine |
