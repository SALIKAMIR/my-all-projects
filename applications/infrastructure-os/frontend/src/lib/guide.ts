/**
 * Interactive application guide.
 *
 * Each step points at a real element in the running UI (a sidebar destination,
 * the header, the page surface); the overlay in `GuideOverlay.tsx` navigates to
 * the route and highlights the element. There is no static documentation page
 * masquerading as a tour — the highlighted targets must exist in the DOM, and a
 * step whose target is missing simply shows its text without a cut-out.
 */

export type GuideMode = 'beginner' | 'professional';

export interface GuideStep {
  id: string;
  /** Workspace group shown in the progress header. */
  section: string;
  title: string;
  /** Route to open before highlighting. */
  route: string;
  /** Value of a `data-guide` attribute in the live UI. */
  target?: string;
  /** Where to place the card relative to the cut-out. */
  placement?: 'right' | 'left' | 'bottom' | 'top';
  beginner: string;
  professional: string;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'welcome',
    section: 'Welcome',
    title: 'Start here',
    route: '/',
    target: 'sidebar',
    placement: 'right',
    beginner:
      'This is the navigation. Everything is grouped by the job you are doing: see how the portfolio is doing, design a building, run the site, buy materials, or check the money. Pick a group and it expands.',
    professional:
      'Seven workspaces, one destination per capability, no duplicate routes. The badge at the top of the sidebar always shows which workspace is active, and the header keeps a breadcrumb of your position.',
  },
  {
    id: 'dashboard',
    section: 'Command Center',
    title: 'Executive dashboard',
    route: '/',
    target: '/',
    placement: 'right',
    beginner:
      'Your morning screen: budget, committed spend, cash flow, milestones, risks and material shortages for every project. Every number is read from the database, so an empty widget means no record has been entered yet.',
    professional:
      'Portfolio KPIs load from the analytics endpoints. Chart series are drawn only from recorded rows, so a single payment month renders as a point rather than a filled area. Date filters re-query the cash-flow series.',
  },
  {
    id: 'page',
    section: 'Command Center',
    title: 'The working page',
    route: '/',
    target: 'page',
    placement: 'bottom',
    beginner:
      'This is the page area. Whatever you choose on the left opens here. Nothing you can see is demo content: lists show real records and empty states stay empty until you create something.',
    professional:
      'Every list uses TanStack Query against /api, with loading, empty and error states. Mutations invalidate their keys so dependent widgets refresh without a page reload.',
  },
  {
    id: 'search',
    section: 'Command Center',
    title: 'Search and jump',
    route: '/',
    target: 'search',
    placement: 'bottom',
    beginner:
      'Press this or Ctrl/Cmd + K to jump anywhere without hunting through the menu. It searches destinations and records.',
    professional:
      'The command palette is keyboard-first: type to filter, arrows to move, Enter to open. It is the fastest route between distant modules.',
  },
  {
    id: 'projects',
    section: 'Projects',
    title: 'Project portfolio',
    route: '/projects',
    target: '/projects',
    placement: 'right',
    beginner:
      'Start here. Create a project with a name, code and site location, then open it to add buildings, floors, tasks, risks and money. A project is the container everything else belongs to.',
    professional:
      'Projects are company-scoped and tenant-guarded. Lifecycle transitions are validated server-side, duplicates copy phases and membership, and archiving is a soft delete that keeps every child record.',
  },
  {
    id: 'structure',
    section: 'Projects',
    title: 'Buildings and levels',
    route: '/structure',
    target: '/structure',
    placement: 'right',
    beginner:
      'A building holds floors, a floor holds rooms and drawings. Build this skeleton first and every later quantity, drawing and model hangs off the right level.',
    professional:
      'Buildings, floors, rooms and zones are project-scoped resources. Floor elevation and floor-to-floor height drive 2D-to-3D extrusion, so correct elevations here prevent bad models later.',
  },
  {
    id: 'compliance',
    section: 'Projects',
    title: 'India compliance checklist',
    route: '/compliance',
    target: '/compliance',
    placement: 'right',
    beginner:
      'A project-wise list of the statutory approvals a Delhi NCR project needs — sanctioned plan, structural safety, fire NOC, labour cess and so on. Mark each one open, submitted or approved and attach the reference number.',
    professional:
      'Items are project-scoped rows with status, authority, application number, fee, dates and evidence. The summary counts open blockers and awaiting-authority items. This is a statutory tracking aid, not an approval.',
  },
  {
    id: 'modeler',
    section: 'Building & Models',
    title: '3D modeler',
    route: '/engineering/model',
    target: '/studio',
    placement: 'right',
    beginner:
      'A full-screen modelling workspace: add shapes, shape them with edit tools, paint them with materials and textures, then save the model against the project. It opens without the sidebar so you get the whole screen.',
    professional:
      'The modeler keeps the polygon mesh so extrude, inset, bevel, loop cut, bridge, boolean and modifiers stay editable. BOM and structural screening read the evaluated mesh, so quantities follow the modifier stack rather than the source primitives.',
  },
  {
    id: 'drawings',
    section: 'Building & Models',
    title: '2D drafting',
    route: '/drawings',
    target: '/drawings',
    placement: 'right',
    beginner:
      'Draw walls, rooms, doors and windows on a plan. Each drawing belongs to a project, and the same geometry feeds the 3D model, the quantity take-off and the bill of materials.',
    professional:
      'The canvas CAD engine supports snapping, layers, hosted openings, dimension objects, immutable revisions and comparison overlays. Geometry is stored in millimetres; display units never alter stored values.',
  },
  {
    id: 'quantities',
    section: 'Commercial',
    title: 'Quantity measurement',
    route: '/takeoff',
    target: '/takeoff',
    placement: 'right',
    beginner:
      'Turn the drawing into numbers: wall lengths, wall areas, room areas, concrete volumes. Send a measured quantity straight into a work item so the estimate is based on the drawing, not on a guess.',
    professional:
      'Measured values carry their status — calculated, estimated or unavailable. Anything that cannot be derived from geometry is flagged instead of being silently substituted.',
  },
  {
    id: 'boq',
    section: 'Commercial',
    title: 'Work and material list',
    route: '/boq',
    target: '/boq',
    placement: 'right',
    beginner:
      'The priced list of work: quantity × rate = amount. Import from a spreadsheet, edit formulas, then export. Approving locks the list until you create a revision.',
    professional:
      'Server-side totals, per-item tax, revision snapshots and approval locking. Approved BOQs are immutable until revised, and a BOQ line can raise a purchase requisition.',
  },
  {
    id: 'site',
    section: 'Site & Resources',
    title: 'Site and progress',
    route: '/site',
    target: '/site',
    placement: 'right',
    beginner:
      'Record what happened on site today: labour, plant, work done. Verified reports push progress into the schedule, so the plan and the site stay in step.',
    professional:
      'Daily reports are idempotent and can be queued offline in IndexedDB. Verification only ever advances task progress — it never moves it backwards.',
  },
  {
    id: 'procurement',
    section: 'Commercial',
    title: 'Purchasing and stock',
    route: '/procurement',
    target: '/procurement',
    placement: 'right',
    beginner:
      'Raise a requisition, get it approved, turn it into a purchase order, receive the material and watch stock update. Every movement is recorded with a reason.',
    professional:
      'Requisition → approval → PO → goods receipt → stock movement is one guarded chain. Stock adjustments pass a negative-stock guard and are written to the movement history with a balance-after.',
  },
  {
    id: 'finance',
    section: 'Commercial',
    title: 'Finance and billing',
    route: '/finance',
    target: '/finance',
    placement: 'right',
    beginner:
      'Budget against actual, invoices, payments and cash position. Payment is capped at the outstanding balance so a typo cannot overpay an invoice.',
    professional:
      'Money is computed server-side in integer paise with one GST split (CGST/SGST intra-state, IGST inter-state). Cost-code variance and contract variations sit beside the invoice ledger.',
  },
  {
    id: 'documents',
    section: 'Collaboration',
    title: 'Documents and approvals',
    route: '/documents',
    target: '/documents',
    placement: 'right',
    beginner:
      'Store drawings and documents with versions, preview them and annotate a page. Send anything that needs a decision through Approvals.',
    professional:
      'Documents are versioned with page-anchored annotations. Approval chains are sequential; only the current approver or a role manager may decide, and every decision is audited.',
  },
  {
    id: 'reports',
    section: 'Intelligence',
    title: 'Reports and analytics',
    route: '/reports',
    target: '/reports',
    placement: 'right',
    beginner:
      'Pull the numbers out of the system: project summary, BOQ, cost, labour, procurement and progress, with a generation date and the units used.',
    professional:
      'Reports run parameterised SQL against the live schema and export to CSV or PDF. Every report states its generation timestamp so a printed copy can be traced back to a data state.',
  },
  {
    id: 'settings',
    section: 'Administration',
    title: 'Settings and audit',
    route: '/settings/company',
    target: '/settings/company',
    placement: 'right',
    beginner:
      'Company identity, tax details, users and roles, integrations, the audit trail and backup. This is where you make the workspace yours.',
    professional:
      'Permissions are enforced server-side on every route. Backup export is company-scoped and restore is additive and validated — it inserts missing rows and never deletes.',
  },
  {
    id: 'done',
    section: 'Done',
    title: 'You are oriented',
    route: '/',
    placement: 'right',
    beginner:
      'That is the whole product. A sensible first run: create a project, add a building and a floor, draw a plan, measure quantities, price them, then record site progress.',
    professional:
      'Suggested first run: project → building → floor → drawing → model sync → take-off → BOQ → requisition → PO → goods receipt → invoice → payment, with compliance items tracked alongside.',
  },
];

/** Index of the first step in the next section, for "skip this section". */
export function nextSectionStart(currentIndex: number): number {
  const current = GUIDE_STEPS[currentIndex];
  if (!current) return GUIDE_STEPS.length - 1;
  const index = GUIDE_STEPS.findIndex((step, position) => position > currentIndex && step.section !== current.section);
  return index === -1 ? GUIDE_STEPS.length - 1 : index;
}
