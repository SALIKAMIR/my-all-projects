import { db, initDb, withTransaction } from './client.js';
import { runMigrations } from './migrate.js';
import { env } from '../config/env.js';
import { hashPassword, uuid } from '../lib/crypto.js';
import { ALL_PERMISSIONS } from '../lib/permissions.js';
import { createDefaultRoles } from '../modules/auth/service.js';
import { postStockMovement } from '../modules/inventory/service.js';

const emptyMode = process.argv.includes('--empty');
const password = env.seed.adminPassword;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
const isoAt = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString();

async function seedPermissions() {
  for (const permission of ALL_PERMISSIONS) {
    await db.query(
      `INSERT INTO permissions (key, label, module, action, category, description)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label, module = EXCLUDED.module,
         action = EXCLUDED.action, category = EXCLUDED.category, description = EXCLUDED.description`,
      [permission.key, permission.label, permission.module, permission.action, permission.category, permission.description],
    );
  }
}

async function ensureUser(email: string, fullName: string, jobTitle: string) {
  const existing = await db.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
  if (existing.rows[0]) return existing.rows[0].id;
  const id = uuid();
  await db.query(
    `INSERT INTO users (id, email, password_hash, full_name, job_title) VALUES ($1,$2,$3,$4,$5)`,
    [id, email, hashPassword(password), fullName, jobTitle],
  );
  return id;
}

async function createWorkspace(name: string, isSample: boolean) {
  const companyId = uuid();
  await db.query('INSERT INTO companies (id, name, is_sample, country, currency) VALUES ($1,$2,$3,$4,$5)', [
    companyId,
    name,
    isSample,
    'United Arab Emirates',
    'INR',
  ]);
  const roleIds = await createDefaultRoles(companyId);
  return { companyId, roleIds };
}

async function seedSample(companyId: string, roleIds: Record<string, string>, adminId: string) {
  const admin = adminId;
  const pm = await ensureUser('pm@essenziat.dev', 'Layla Haddad', 'Project Manager');
  const architect = await ensureUser('architect@essenziat.dev', 'Omar Nasser', 'Lead Architect');
  const qs = await ensureUser('qs@essenziat.dev', 'Priya Raman', 'Quantity Surveyor');
  const site = await ensureUser('site@essenziat.dev', 'Yusuf Karim', 'Site Engineer');
  const finance = await ensureUser('finance@essenziat.dev', 'Hana Saleh', 'Finance Manager');
  const client = await ensureUser('client@essenziat.dev', 'Marina Bay Holdings', 'Client Representative');

  for (const [userId, roleKey, title] of [
    [pm, 'project_manager', 'Project Manager'],
    [architect, 'architect', 'Lead Architect'],
    [qs, 'quantity_surveyor', 'Quantity Surveyor'],
    [site, 'site_engineer', 'Site Engineer'],
    [finance, 'finance_manager', 'Finance Manager'],
    [client, 'client', 'Client Representative'],
  ] as const) {
    await db.query(
      `INSERT INTO company_memberships (id, company_id, user_id, role_id, title, status)
       VALUES ($1,$2,$3,$4,$5,'active') ON CONFLICT DO NOTHING`,
      [uuid(), companyId, userId, roleIds[roleKey], title],
    );
  }

  // ---------------------------------------------------------------- projects
  const projects = [
    {
      id: uuid(),
      code: 'MBR-01',
      name: 'Marina Bay Residences',
      type: 'building',
      status: 'active',
      priority: 'high',
      budget: 48_000_000,
      contract: 52_400_000,
      start: iso(-180),
      end: iso(240),
      client: 'Marina Bay Holdings',
      address: 'Plot 14, Marina District',
      city: 'Dubai',
    },
    {
      id: uuid(),
      code: 'ARI-02',
      name: 'Al Rayyan Interchange',
      type: 'infrastructure',
      status: 'active',
      priority: 'critical',
      budget: 96_500_000,
      contract: 104_000_000,
      start: iso(-300),
      end: iso(120),
      client: 'Roads & Transport Authority',
      address: 'Al Rayyan Corridor, Chainage 4+200',
      city: 'Abu Dhabi',
    },
    {
      id: uuid(),
      code: 'HPF-03',
      name: 'Harbour Point Fitout',
      type: 'fitout',
      status: 'planning',
      priority: 'medium',
      budget: 12_500_000,
      contract: 13_800_000,
      start: iso(30),
      end: iso(300),
      client: 'Harbour Point Retail LLC',
      address: 'Level 2, Harbour Point Mall',
      city: 'Dubai',
    },
  ];

  for (const project of projects) {
    await db.query(
      `INSERT INTO projects (id, company_id, code, name, description, client_name, project_type, site_address, city,
                             country, start_date, planned_end_date, contract_value, approved_budget, currency, status,
                             priority, manager_user_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'United Arab Emirates',$10,$11,$12,$13,'INR',$14,$15,$16,$17)`,
      [
        project.id,
        companyId,
        project.code,
        project.name,
        `${project.name} delivered under a design-and-build contract.`,
        project.client,
        project.type,
        project.address,
        project.city,
        project.start,
        project.end,
        project.contract,
        project.budget,
        project.status,
        project.priority,
        pm,
        admin,
      ],
    );
    await db.query(
      `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
       VALUES ($1,$2,$3,$4,'project_manager') ON CONFLICT DO NOTHING`,
      [uuid(), project.id, pm, companyId],
    );
    await db.query(
      `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
       VALUES ($1,$2,$3,$4,'member') ON CONFLICT DO NOTHING`,
      [uuid(), project.id, admin, companyId],
    );
  }

  const marina = projects[0];
  const interchange = projects[1];

  // Client portal access for the marina project.
  await db.query(
    `INSERT INTO client_portal_access (id, company_id, project_id, user_id, can_view_financials, can_view_drawings, can_approve)
     VALUES ($1,$2,$3,$4,true,true,false) ON CONFLICT DO NOTHING`,
    [uuid(), companyId, marina.id, client],
  );
  await db.query(
    `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
     VALUES ($1,$2,$3,$4,'client') ON CONFLICT DO NOTHING`,
    [uuid(), marina.id, client, companyId],
  );

  // ------------------------------------------------------------ phases/tasks
  const phaseNames = ['Enabling & Substructure', 'Superstructure', 'Envelope & MEP', 'Fitout & Handover'];
  const phaseIds: string[] = [];
  for (const [index, name] of phaseNames.entries()) {
    const id = uuid();
    phaseIds.push(id);
    await db.query(
      `INSERT INTO project_phases (id, company_id, project_id, name, sequence, start_date, end_date, progress, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        companyId,
        marina.id,
        name,
        index + 1,
        iso(-180 + index * 105),
        iso(-80 + index * 105),
        index === 0 ? 100 : index === 1 ? 62 : index === 2 ? 18 : 0,
        index === 0 ? 'completed' : index < 3 ? 'active' : 'planned',
      ],
    );
  }

  const taskDefinitions: {
    name: string;
    phase: number;
    start: number;
    days: number;
    progress: number;
    status: string;
  }[] = [
    { name: 'Site establishment and hoarding', phase: 0, start: -180, days: 20, progress: 100, status: 'completed' },
    { name: 'Excavation and shoring', phase: 0, start: -160, days: 35, progress: 100, status: 'completed' },
    { name: 'Piling and pile caps', phase: 0, start: -125, days: 40, progress: 100, status: 'completed' },
    { name: 'Ground slab and raft', phase: 0, start: -85, days: 25, progress: 100, status: 'completed' },
    { name: 'Columns and shear walls L1–L4', phase: 1, start: -60, days: 45, progress: 88, status: 'in_progress' },
    { name: 'Post-tensioned slabs L1–L4', phase: 1, start: -40, days: 55, progress: 61, status: 'in_progress' },
    { name: 'Core and stair construction', phase: 1, start: -30, days: 60, progress: 44, status: 'in_progress' },
    { name: 'Facade unit installation', phase: 2, start: 20, days: 70, progress: 0, status: 'planned' },
    { name: 'MEP first fix', phase: 2, start: 35, days: 60, progress: 0, status: 'planned' },
    { name: 'Internal fitout', phase: 3, start: 110, days: 80, progress: 0, status: 'planned' },
    { name: 'Testing and commissioning', phase: 3, start: 195, days: 30, progress: 0, status: 'planned' },
    { name: 'Handover and snagging', phase: 3, start: 225, days: 15, progress: 0, status: 'planned' },
  ];

  const taskIds: string[] = [];
  for (const [index, task] of taskDefinitions.entries()) {
    const id = uuid();
    taskIds.push(id);
    await db.query(
      `INSERT INTO project_tasks (id, company_id, project_id, phase_id, wbs_code, name, start_date, end_date,
                                  duration_days, progress, status, priority, assignee_user_id, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        id,
        companyId,
        marina.id,
        phaseIds[task.phase],
        `1.${index + 1}`,
        task.name,
        iso(task.start),
        iso(task.start + task.days - 1),
        task.days,
        task.progress,
        task.status,
        'medium',
        index < 4 ? site : pm,
        index + 1,
      ],
    );
  }
  // Correct baseline columns (baseline_start/baseline_end) with proper values.
  for (const [index, task] of taskDefinitions.entries()) {
    await db.query('UPDATE project_tasks SET baseline_start = $1, baseline_end = $2 WHERE id = $3', [
      iso(task.start),
      iso(task.start + task.days - 1),
      taskIds[index],
    ]);
  }

  for (let index = 0; index < taskIds.length - 1; index += 1) {
    await db.query(
      `INSERT INTO task_dependencies (id, company_id, project_id, predecessor_id, successor_id, type, lag_days)
       VALUES ($1,$2,$3,$4,$5,'FS',0) ON CONFLICT DO NOTHING`,
      [uuid(), companyId, marina.id, taskIds[index], taskIds[index + 1]],
    );
  }

  const milestones = [
    { name: 'Structure topped out', due: iso(40), status: 'in_progress', amount: 8_000_000 },
    { name: 'Facade watertight', due: iso(95), status: 'pending', amount: 6_500_000 },
    { name: 'Practical completion', due: iso(235), status: 'pending', amount: 9_000_000 },
    { name: 'Substructure complete', due: iso(-60), status: 'completed', amount: 5_000_000 },
  ];
  for (const milestone of milestones) {
    await db.query(
      `INSERT INTO project_milestones (id, company_id, project_id, name, due_date, completed_at, amount, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        uuid(),
        companyId,
        marina.id,
        milestone.name,
        milestone.due,
        milestone.status === 'completed' ? iso(-58) : null,
        milestone.amount,
        milestone.status,
      ],
    );
  }

  const risks = [
    ['Late facade procurement', 'Curtain wall supplier lead time exceeds programme float.', 'high', 'high', 'critical', 'mitigating'],
    ['Groundwater ingress at basement', 'Dewatering capacity may be insufficient during wet season.', 'medium', 'high', 'high', 'open'],
  ];
  for (const risk of risks) {
    await db.query(
      `INSERT INTO project_risks (id, company_id, project_id, title, description, probability, impact, severity, status, owner_user_id, mitigation, due_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [uuid(), companyId, marina.id, risk[0], risk[1], risk[2], risk[3], risk[4], risk[5], pm, 'Weekly review with package manager.', iso(30)],
    );
  }

  await db.query(
    `INSERT INTO project_issues (id, company_id, project_id, title, description, severity, status, assignee_user_id, due_date, created_by)
     VALUES ($1,$2,$3,$4,$5,'medium','in_progress',$6,$7,$8)`,
    [
      uuid(),
      companyId,
      marina.id,
      'Tower crane permit renewal',
      'Permit expires in three weeks; renewal package submitted.',
      pm,
      iso(21),
      site,
    ],
  );

  // -------------------------------------------------------------- buildings
  const buildingId = uuid();
  await db.query(
    'INSERT INTO buildings (id, company_id, project_id, name, description, floors_count) VALUES ($1,$2,$3,$4,$5,4)',
    [buildingId, companyId, marina.id, 'Tower A', 'Residential tower with ground floor amenities.'],
  );
  const floorId = uuid();
  await db.query(
    `INSERT INTO building_floors (id, company_id, building_id, project_id, name, level, elevation_m, height_m)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [floorId, companyId, buildingId, marina.id, 'Level 01', 1, 3.6, 3.2],
  );
  await db.query(
    `INSERT INTO buildings_rooms (id, company_id, floor_id, project_id, name, number, room_type, area_sqm)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [uuid(), companyId, floorId, marina.id, 'Living / Dining', '101', 'residential', 42.5],
  );

  // --------------------------------------------------------------- drawings
  const layers = [
    { id: 'layer-walls', name: 'Walls', color: '#e5e7eb', visible: true, locked: false },
    { id: 'layer-openings', name: 'Doors & Windows', color: '#f59e0b', visible: true, locked: false },
    { id: 'layer-rooms', name: 'Rooms', color: '#93c5fd', visible: true, locked: false },
    { id: 'layer-annotations', name: 'Annotations', color: '#34d399', visible: true, locked: false },
  ];
  const drawingId = uuid();
  const drawingObjects = [
    { id: 'w1', type: 'wall', layerId: 'layer-walls', points: [{ x: 0, y: 0 }, { x: 14000, y: 0 }], strokeWidth: 200, color: '#e5e7eb' },
    { id: 'w2', type: 'wall', layerId: 'layer-walls', points: [{ x: 14000, y: 0 }, { x: 14000, y: 10000 }], strokeWidth: 200, color: '#e5e7eb' },
    { id: 'w3', type: 'wall', layerId: 'layer-walls', points: [{ x: 14000, y: 10000 }, { x: 0, y: 10000 }], strokeWidth: 200, color: '#e5e7eb' },
    { id: 'w4', type: 'wall', layerId: 'layer-walls', points: [{ x: 0, y: 10000 }, { x: 0, y: 0 }], strokeWidth: 200, color: '#e5e7eb' },
    { id: 'w5', type: 'wall', layerId: 'layer-walls', points: [{ x: 8000, y: 0 }, { x: 8000, y: 6000 }], strokeWidth: 150, color: '#e5e7eb' },
    { id: 'r1', type: 'room', layerId: 'layer-rooms', x: 200, y: 200, width: 7600, height: 9600, label: 'Living / Dining', color: '#93c5fd', strokeWidth: 40 },
    { id: 'r2', type: 'room', layerId: 'layer-rooms', x: 8200, y: 200, width: 5600, height: 5600, label: 'Master Bedroom', color: '#93c5fd', strokeWidth: 40 },
    { id: 'd1', type: 'door', layerId: 'layer-openings', x: 8000, y: 5200, width: 900, strokeWidth: 60, color: '#f59e0b' },
    { id: 'k1', type: 'window', layerId: 'layer-openings', x: 3000, y: 0, width: 1800, strokeWidth: 200, color: '#fbbf24' },
    { id: 't1', type: 'text', layerId: 'layer-annotations', x: 400, y: 10600, height: 320, label: 'LEVEL 01 — GENERAL ARRANGEMENT', color: '#34d399' },
  ];
  await db.query(
    `INSERT INTO drawings (id, company_id, project_id, building_id, floor_id, number, title, discipline, category, scale, units,
                           status, revision, native_data, created_by, updated_by)
     VALUES ($1,$2,$3,$4,$5,'A-101','Level 01 General Arrangement','architectural','general-arrangement','1:100','mm',
             'approved','B',$6,$7,$7)`,
    [
      drawingId,
      companyId,
      marina.id,
      buildingId,
      floorId,
      JSON.stringify({ objects: drawingObjects, layers, units: 'mm' }),
      architect,
    ],
  );
  for (const [index, layer] of layers.entries()) {
    await db.query(
      `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [uuid(), companyId, drawingId, layer.name, layer.color, layer.visible, layer.locked, index],
    );
  }
  await db.query(
    `INSERT INTO drawing_versions (id, company_id, drawing_id, revision, description, data, approval_status, created_by)
     VALUES ($1,$2,$3,'B','Issued for construction',$4,'approved',$5)`,
    [uuid(), companyId, drawingId, JSON.stringify({ objects: drawingObjects, layers, units: 'mm' }), architect],
  );

  const structuralId = uuid();
  await db.query(
    `INSERT INTO drawings (id, company_id, project_id, number, title, discipline, category, scale, units, status, revision,
                           native_data, created_by, updated_by)
     VALUES ($1,$2,$3,'S-201','Level 01 Slab Reinforcement','structural','structural-layout','1:50','mm','in_review','A',$4,$5,$5)`,
    [
      structuralId,
      companyId,
      marina.id,
      JSON.stringify({
        objects: [
          { id: 's1', type: 'rectangle', layerId: 'layer-walls', x: 0, y: 0, width: 14000, height: 10000, strokeWidth: 120, color: '#e5e7eb' },
          { id: 's2', type: 'column', layerId: 'layer-walls', x: 3000, y: 3000, width: 600, height: 600, strokeWidth: 40, color: '#4b5563' },
          { id: 's3', type: 'column', layerId: 'layer-walls', x: 10400, y: 3000, width: 600, height: 600, strokeWidth: 40, color: '#4b5563' },
        ],
        layers,
        units: 'mm',
      }),
      architect,
    ],
  );
  await db.query(
    `INSERT INTO drawing_comments (id, company_id, drawing_id, body, x, y, author_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [uuid(), companyId, structuralId, 'Confirm lap length at grid C before issuing for construction.', 4800, 6200, qs],
  );

  // ------------------------------------------------------------------ BOQ
  const boqId = uuid();
  await db.query(
    `INSERT INTO boqs (id, company_id, project_id, title, description, currency, status, revision, tax_percent, created_by, totals)
     VALUES ($1,$2,$3,'Marina Bay — Structure & Envelope','Measured works for substructure and superstructure.','INR','draft','A',5,$4,$5)`,
    [boqId, companyId, marina.id, qs, JSON.stringify({ subtotal: 0, tax: 0, total: 0, itemCount: 0 })],
  );
  const boqItems = [
    { no: '001', desc: 'Excavation in ordinary soil', unit: 'm3', l: 45, w: 28, h: 4.5, rate: 32, tax: 5, formula: 'VOLUME' },
    { no: '002', desc: 'Blinding concrete 50mm', unit: 'm2', l: 45, w: 28, h: null, rate: 48, tax: 5, formula: 'AREA' },
    { no: '003', desc: 'Reinforced concrete raft foundation', unit: 'm3', l: 45, w: 28, h: 0.9, rate: 620, tax: 5, formula: 'VOLUME' },
    { no: '004', desc: 'Waterproofing membrane to raft', unit: 'm2', l: 46, w: 29, h: null, rate: 78, tax: 5, formula: 'AREA' },
    { no: '005', desc: 'Reinforced concrete columns', unit: 'm3', l: null, w: null, h: null, rate: 780, tax: 5, formula: 'MANUAL', qty: 168 },
    { no: '006', desc: 'Post-tensioned slabs', unit: 'm2', l: null, w: null, h: null, rate: 410, tax: 5, formula: 'MANUAL', qty: 4200 },
    { no: '007', desc: 'Unitised curtain wall', unit: 'm2', l: null, w: null, h: null, rate: 1250, tax: 5, formula: 'MANUAL', qty: 3100 },
    { no: '008', desc: 'Aluminium sliding doors', unit: 'no', l: null, w: null, h: null, rate: 4200, tax: 5, formula: 'COUNT', qty: 96 },
  ];
  for (const [index, item] of boqItems.entries()) {
    const { calculateBoqItem } = await import('../modules/boq/service.js');
    const calc = calculateBoqItem({
      length: item.l,
      width: item.w,
      height: item.h,
      quantity: (item as { qty?: number }).qty ?? 0,
      rate: item.rate,
      taxPercent: item.tax,
      formula: item.formula,
    });
    await db.query(
      `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, unit, length, width, height,
                              quantity, rate, amount, tax_percent, total, formula, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        uuid(),
        companyId,
        boqId,
        marina.id,
        item.no,
        item.desc,
        item.unit,
        item.l,
        item.w,
        item.h,
        calc.quantity,
        item.rate,
        calc.amount,
        item.tax,
        calc.total,
        item.formula,
        index,
      ],
    );
  }
  const { recalculateBoq } = await import('../modules/boq/service.js');
  await recalculateBoq(boqId, companyId);

  // -------------------------------------------------------- cost & budgets
  const costCodes = [
    { code: '01-ST', name: 'Substructure' },
    { code: '02-SU', name: 'Superstructure' },
    { code: '03-EN', name: 'Envelope' },
    { code: '04-ME', name: 'MEP' },
  ];
  const costCodeIds: Record<string, string> = {};
  for (const code of costCodes) {
    const id = uuid();
    costCodeIds[code.code] = id;
    await db.query(
      'INSERT INTO cost_codes (id, company_id, project_id, code, name) VALUES ($1,$2,$3,$4,$5)',
      [id, companyId, marina.id, code.code, code.name],
    );
    await db.query(
      `INSERT INTO budgets (id, company_id, project_id, cost_code_id, name, period, amount, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [uuid(), companyId, marina.id, id, `${code.name} budget`, 'FY2026', code.code === '01-ST' ? 9_500_000 : code.code === '02-SU' ? 18_400_000 : code.code === '03-EN' ? 11_000_000 : 9_100_000, finance],
    );
  }

  const expenses = [
    ['Piling subcontract certificate 04', 'Gulf Foundations LLC', 2_850_000, '01-ST', -45, 'approved'],
    ['Concrete supply — March', 'Emirates Readymix', 1_420_000, '02-SU', -30, 'approved'],
    ['Rebar supply — March', 'Union Steel', 2_160_000, '02-SU', -25, 'approved'],
    ['Tower crane monthly hire', 'LiftTech', 185_000, '02-SU', -12, 'submitted'],
  ];
  for (const [description, vendor, amount, costCode, offset, status] of expenses as [string, string, number, string, number, string][]) {
    await db.query(
      `INSERT INTO expenses (id, company_id, project_id, cost_code_id, description, vendor, amount, expense_date, status, created_by, approved_by, approved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        uuid(),
        companyId,
        marina.id,
        costCodeIds[costCode],
        description,
        vendor,
        amount,
        iso(offset),
        status,
        finance,
        status === 'approved' ? admin : null,
        status === 'approved' ? iso(offset + 1) : null,
      ],
    );
  }

  // ------------------------------------------------------------- suppliers
  const supplierIds: string[] = [];
  for (const [name, category, email] of [
    ['Emirates Readymix', 'Concrete', 'sales@readymix.example'],
    ['Union Steel Trading', 'Reinforcement', 'orders@unionsteel.example'],
    ['LiftTech Equipment', 'Plant hire', 'hire@lifttech.example'],
  ]) {
    const id = uuid();
    supplierIds.push(id);
    await db.query(
      `INSERT INTO suppliers (id, company_id, name, category, email, phone, status, rating)
       VALUES ($1,$2,$3,$4,$5,'+971 4 000 0000','active',4.2)`,
      [id, companyId, name, category, email],
    );
  }

  const materialIds: string[] = [];
  for (const [code, name, category, unit, reorder, cost] of [
    ['MAT-CON-40', 'Ready-mix concrete C40', 'Concrete', 'm3', 50, 285],
    ['MAT-STL-16', 'Reinforcement bar 16mm', 'Steel', 't', 20, 2650],
    ['MAT-BLK-200', 'Concrete blocks 200mm', 'Masonry', 'no', 2000, 3.4],
    ['MAT-CEM-50', 'Cement 50kg bag', 'Cement', 'bag', 500, 18],
    ['MAT-PLY-18', 'Plywood 18mm', 'Formwork', 'sheet', 150, 62],
  ] as [string, string, string, string, number, number][]) {
    const id = uuid();
    materialIds.push(id);
    await db.query(
      `INSERT INTO material_items (id, company_id, code, name, category, unit, reorder_level, unit_cost, tax_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,5)`,
      [id, companyId, code, name, category, unit, reorder, cost],
    );
  }

  const warehouseIds: string[] = [];
  for (const [name, type] of [
    ['Site Store — Marina Bay', 'site'],
    ['Central Warehouse — Jebel Ali', 'central'],
  ] as [string, string][]) {
    const id = uuid();
    warehouseIds.push(id);
    await db.query(
      'INSERT INTO warehouses (id, company_id, project_id, name, location, type) VALUES ($1,$2,$3,$4,$5,$6)',
      [id, companyId, type === 'site' ? marina.id : null, name, type === 'site' ? 'Marina District' : 'Jebel Ali Industrial', type],
    );
  }

  const supplierForSteel = supplierIds[1];
  const poId = uuid();
  const poLineId = uuid();
  await db.query(
    `INSERT INTO purchase_orders (id, company_id, project_id, number, supplier_id, order_date, expected_date, currency,
                                  subtotal, tax_amount, total, status, approved_by, approved_at, created_by, notes)
     VALUES ($1,$2,$3,'PO-2026-0001',$4,$5,$6,'INR',53000,2650,55650,'sent',$7,$8,$9,'Reinforcement for L2 slab')`,
    [poId, companyId, marina.id, supplierForSteel, iso(-20), iso(-6), admin, isoAt(-18), pm],
  );
  await db.query(
    `INSERT INTO purchase_order_lines (id, company_id, purchase_order_id, item_id, description, unit, quantity, rate, amount, sort_order)
     VALUES ($1,$2,$3,$4,'Reinforcement bar 16mm','t',20,2650,53000,0)`,
    [poLineId, companyId, poId, materialIds[1]],
  );

  await withTransaction(async (tx) => {
    const receiptId = uuid();
    await tx.query(
      `INSERT INTO goods_receipts (id, company_id, project_id, purchase_order_id, warehouse_id, number, received_date, received_by, notes)
       VALUES ($1,$2,$3,$4,$5,'GRN-2026-0001',$6,$7,'Delivered in full')`,
      [receiptId, companyId, marina.id, poId, warehouseIds[0], iso(-5), site],
    );
    await tx.query(
      `INSERT INTO goods_receipt_lines (id, company_id, goods_receipt_id, purchase_order_line_id, item_id, quantity, unit_cost)
       VALUES ($1,$2,$3,$4,$5,20,2650)`,
      [uuid(), companyId, receiptId, poLineId, materialIds[1]],
    );
    await tx.query('UPDATE purchase_order_lines SET quantity_received = 20 WHERE id = $1', [poLineId]);
    await tx.query("UPDATE purchase_orders SET status = 'received' WHERE id = $1", [poId]);
    await postStockMovement(tx, {
      companyId,
      projectId: marina.id,
      warehouseId: warehouseIds[0],
      itemId: materialIds[1],
      type: 'receipt',
      quantity: 20,
      unitCost: 2650,
      referenceType: 'goods_receipt',
      referenceId: receiptId,
      note: 'Opening receipt for sample data',
      userId: site,
    });
    await postStockMovement(tx, {
      companyId,
      projectId: marina.id,
      warehouseId: warehouseIds[1],
      itemId: materialIds[0],
      type: 'receipt',
      quantity: 320,
      unitCost: 285,
      referenceType: 'opening',
      note: 'Opening balance for sample data',
      userId: site,
    });
    await postStockMovement(tx, {
      companyId,
      projectId: marina.id,
      warehouseId: warehouseIds[1],
      itemId: materialIds[2],
      type: 'receipt',
      quantity: 1200,
      unitCost: 3.4,
      referenceType: 'opening',
      note: 'Opening balance for sample data',
      userId: site,
    });
  });

  // ------------------------------------------------------------- contracts
  const mainContractId = uuid();
  await db.query(
    `INSERT INTO contracts (id, company_id, project_id, number, title, type, counterparty, value, start_date, end_date,
                            retention_percent, advance_amount, status)
     VALUES ($1,$2,$3,'C-2025-014','Main construction contract','main','Marina Bay Holdings',52400000,$4,$5,5,5240000,'active')`,
    [mainContractId, companyId, marina.id, iso(-200), iso(300)],
  );
  await db.query(
    `INSERT INTO contracts (id, company_id, project_id, number, title, type, counterparty, value, start_date, end_date,
                            retention_percent, status)
     VALUES ($1,$2,$3,'SC-2025-031','Piling and shoring subcontract','subcontract','Gulf Foundations LLC',9500000,$4,$5,5,'active')`,
    [uuid(), companyId, marina.id, iso(-190), iso(-60)],
  );
  await db.query(
    `INSERT INTO variation_orders (id, company_id, project_id, contract_id, number, title, description, amount, time_impact_days, status, created_by)
     VALUES ($1,$2,$3,$4,'VO-001','Additional basement waterproofing','Revised waterproofing detail to raft and retaining walls.',420000,7,'submitted',$5)`,
    [uuid(), companyId, marina.id, mainContractId, qs],
  );

  // ---------------------------------------------------------------- finance
  const receivableId = uuid();
  await db.query(
    `INSERT INTO invoices (id, company_id, project_id, direction, number, counterparty, contract_id, issue_date, due_date,
                           amount, tax_amount, retention_percent, status, amount_paid, created_by, approved_by, approved_at)
     VALUES ($1,$2,$3,'receivable','INV-2026-0001','Marina Bay Holdings',$4,$5,$6,7350000,0,5,'partially_paid',3675000,$7,$8,$9)`,
    [receivableId, companyId, marina.id, mainContractId, iso(-30), iso(0), finance, admin, isoAt(-28)],
  );
  await db.query(
    `INSERT INTO invoice_lines (id, company_id, invoice_id, description, quantity, unit, rate, amount, cost_code_id, sort_order)
     VALUES ($1,$2,$3,'Interim payment certificate 06 — structure',1,'cert',7350000,7350000,$4,0)`,
    [uuid(), companyId, receivableId, costCodeIds['02-SU']],
  );
  await db.query(
    `INSERT INTO payments (id, company_id, invoice_id, amount, method, reference, paid_at, recorded_by)
     VALUES ($1,$2,$3,3675000,'bank_transfer','TT-88213',$4,$5)`,
    [uuid(), companyId, receivableId, iso(-12), finance],
  );

  const payableId = uuid();
  await db.query(
    `INSERT INTO invoices (id, company_id, project_id, direction, number, counterparty, issue_date, due_date, amount,
                           tax_amount, status, created_by, approved_by, approved_at)
     VALUES ($1,$2,$3,'payable','BIL-2026-0001','Gulf Foundations LLC',$4,$5,2850000,142500,'approved',$6,$7,$8)`,
    [payableId, companyId, marina.id, iso(-25), iso(-5), finance, admin, isoAt(-23)],
  );

  // ------------------------------------------------------------- operations
  const siteId = uuid();
  await db.query(
    `INSERT INTO sites (id, company_id, project_id, name, location, supervisor_user_id, status)
     VALUES ($1,$2,$3,'Marina Bay Site Office','Plot 14, Marina District',$4,'active')`,
    [siteId, companyId, marina.id, site],
  );

  const dprs = [
    { date: iso(-1), workforce: 148, completed: 'L2 slab post-tensioning completed on grid A–D.', delays: 'Concrete pump breakdown for 2 hours.', weather: 'Clear', status: 'submitted' },
    { date: iso(-2), workforce: 156, completed: 'Column formwork stripped on grid A; rebar fixing progressed.', delays: 'None.', weather: 'Hazy', status: 'verified' },
    { date: iso(-3), workforce: 141, completed: 'Core wall jump form advanced to L3.', delays: 'Late delivery of embedded items.', weather: 'Clear', status: 'verified' },
  ];
  for (const dpr of dprs) {
    const id = uuid();
    await db.query(
      `INSERT INTO daily_progress_reports (id, company_id, project_id, site_id, report_date, weather, temperature_c,
                                           workforce_count, work_completed, work_in_progress, delays, issues,
                                           engineer_user_id, status, supervisor_verified_by, verified_at, client_uuid, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,34,$7,$8,'Facade bracket setting out and MEP sleeves',$9,NULL,$10,$11,$12,$13,$14,$10)`,
      [
        id,
        companyId,
        marina.id,
        siteId,
        dpr.date,
        dpr.weather,
        dpr.workforce,
        dpr.completed,
        dpr.delays,
        site,
        dpr.status,
        dpr.status === 'verified' ? pm : null,
        dpr.status === 'verified' ? isoAt(-2) : null,
        `seed-dpr-${dpr.date}`,
      ],
    );
    for (const [category, count] of [
      ['Steel fixers', 42],
      ['Formwork carpenters', 36],
      ['Concrete labour', 24],
      ['MEP technicians', 18],
      ['General labour', 28],
    ] as [string, number][]) {
      await db.query(
        'INSERT INTO dpr_labour_entries (id, company_id, dpr_id, worker_category, count, hours) VALUES ($1,$2,$3,$4,$5,8)',
        [uuid(), companyId, id, category, count],
      );
    }
  }

  const contractors = [
    ['Gulf Foundations LLC', 'Piling & shoring', 4.5],
    ['Al Noor Formwork', 'Formwork & concrete', 4.1],
    ['Precision MEP', 'Mechanical & electrical', 3.8],
  ];
  const contractorIds: string[] = [];
  for (const [name, trade, rating] of contractors as [string, string, number][]) {
    const id = uuid();
    contractorIds.push(id);
    await db.query(
      `INSERT INTO contractors (id, company_id, name, trade, rating, status, payment_terms, contact_name, phone)
       VALUES ($1,$2,$3,$4,$5,'active','30 days from certificate',$6,'+971 4 111 2222')`,
      [id, companyId, name, trade, rating, 'Site Manager'],
    );
  }
  await db.query(
    `INSERT INTO work_orders (id, company_id, project_id, contractor_id, number, scope, value, start_date, end_date, progress, status)
     VALUES ($1,$2,$3,$4,'WO-2026-001','Formwork and concrete to L1–L4 slabs',3400000,$5,$6,58,'in_progress')`,
    [uuid(), companyId, marina.id, contractorIds[1], iso(-70), iso(60)],
  );

  const workerIds: string[] = [];
  for (const [name, skill, contractorIndex, rate] of [
    ['Rahul Kumar', 'Steel fixer', 1, 95],
    ['Mohammed Aslam', 'Carpenter', 1, 90],
    ['Suresh Patel', 'Mason', 1, 85],
    ['Ajith Singh', 'Electrician', 2, 120],
    ['Bilal Ahmed', 'Plumber', 2, 115],
    ['Deepak Rai', 'General labour', 0, 70],
  ] as [string, string, number, number][]) {
    const id = uuid();
    workerIds.push(id);
    await db.query(
      `INSERT INTO labour_workers (id, company_id, code, full_name, skill, contractor_id, daily_rate, status, joined_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8)`,
      [id, companyId, `W-${workerIds.length}`, name, skill, contractorIds[contractorIndex], rate, iso(-120)],
    );
  }
  for (const offset of [-1, -2, -3]) {
    for (const workerId of workerIds) {
      await db.query(
        `INSERT INTO attendance (id, company_id, project_id, worker_id, work_date, status, hours, overtime_hours, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'present',8,$6,$7) ON CONFLICT DO NOTHING`,
        [uuid(), companyId, marina.id, workerId, iso(offset), offset === -1 ? 2 : 0, site],
      );
    }
  }

  const equipmentIds: string[] = [];
  for (const [code, name, type, rate, status] of [
    ['EQ-TC-01', 'Tower crane Potain MDT 389', 'crane', 320, 'in_use'],
    ['EQ-EX-02', 'Excavator CAT 336', 'earthmoving', 210, 'in_use'],
    ['EQ-CP-03', 'Concrete pump Putzmeister', 'concrete', 180, 'maintenance'],
  ] as [string, string, string, number, string][]) {
    const id = uuid();
    equipmentIds.push(id);
    await db.query(
      `INSERT INTO equipment (id, company_id, code, name, type, ownership, hourly_rate, status)
       VALUES ($1,$2,$3,$4,$5,'owned',$6,$7)`,
      [id, companyId, code, name, type, rate, status],
    );
  }
  for (const offset of [-1, -2]) {
    await db.query(
      `INSERT INTO equipment_usage_logs (id, company_id, project_id, equipment_id, usage_date, hours, fuel_litres, cost, created_by)
       VALUES ($1,$2,$3,$4,$5,9,42,2880,$6)`,
      [uuid(), companyId, marina.id, equipmentIds[0], iso(offset), site],
    );
  }
  await db.query(
    `INSERT INTO maintenance_records (id, company_id, equipment_id, type, performed_on, description, cost, next_due_date, performed_by, status)
     VALUES ($1,$2,$3,'corrective',$4,'Hydraulic hose replacement',1850,$5,'Putzmeister service','completed')`,
    [uuid(), companyId, equipmentIds[2], iso(-4), iso(86)],
  );

  // -------------------------------------------------------- quality & safety
  const templateId = uuid();
  await db.query(
    `INSERT INTO inspection_templates (id, company_id, name, discipline, description, checklist, requires_professional_validation, created_by)
     VALUES ($1,$2,'Pre-pour reinforcement inspection','civil','Checks reinforcement before concrete placement.',$3,true,$4)`,
    [
      templateId,
      companyId,
      JSON.stringify([
        { item: 'Bar diameter and spacing match approved drawings', category: 'Reinforcement' },
        { item: 'Cover blocks installed at specified spacing', category: 'Durability' },
        { item: 'Laps and anchorage lengths verified', category: 'Reinforcement' },
        { item: 'Formwork tight, clean and release-agent applied', category: 'Formwork' },
        { item: 'Embedded items and sleeves in place', category: 'Services' },
        { item: 'Approved inspection request signed by consultant', category: 'Documentation' },
      ]),
      qs,
    ],
  );
  const inspectionId = uuid();
  await db.query(
    `INSERT INTO inspections (id, company_id, project_id, template_id, number, title, location, scheduled_date,
                              inspector_user_id, status, result, notes, completed_at, created_by)
     VALUES ($1,$2,$3,$4,'INS-0001','L2 slab reinforcement — grid A–D','Level 02, grid A–D',$5,$6,'completed','conditional',
             'Cover blocks corrected on site and re-verified.',$7,$8)`,
    [inspectionId, companyId, marina.id, templateId, iso(-3), qs, isoAt(-3), site],
  );
  const checklistResults = ['pass', 'conditional', 'pass', 'pass', 'pass', 'pass'];
  for (const [index, result] of checklistResults.entries()) {
    await db.query(
      `INSERT INTO inspection_results (id, company_id, inspection_id, checklist_item, result, comment, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        uuid(),
        companyId,
        inspectionId,
        [
          'Bar diameter and spacing match approved drawings',
          'Cover blocks installed at specified spacing',
          'Laps and anchorage lengths verified',
          'Formwork tight, clean and release-agent applied',
          'Embedded items and sleeves in place',
          'Approved inspection request signed by consultant',
        ][index],
        result,
        result === 'conditional' ? 'Three cover blocks replaced before pour.' : null,
        index,
      ],
    );
  }
  const ncrId = uuid();
  await db.query(
    `INSERT INTO non_conformance_reports (id, company_id, project_id, inspection_id, number, title, description, severity, status, raised_by, raised_at)
     VALUES ($1,$2,$3,$4,'NCR-0001','Insufficient concrete cover at L2 slab edge','Cover measured 18mm against 25mm specified at two locations.', 'major','verification',$5,$6)`,
    [ncrId, companyId, marina.id, inspectionId, qs, isoAt(-3)],
  );
  await db.query(
    `INSERT INTO corrective_actions (id, company_id, project_id, ncr_id, description, assignee_user_id, due_date, status)
     VALUES ($1,$2,$3,$4,'Replace cover blocks, re-inspect and submit photographic evidence.',$5,$6,'completed')`,
    [uuid(), companyId, marina.id, ncrId, site, iso(2)],
  );

  await db.query(
    `INSERT INTO safety_records (id, company_id, project_id, type, record_date, description, severity, action, status, reported_by)
     VALUES
     ($1,$2,$3,'observation',$4,'Housekeeping required at level 2 material laydown area.','medium','Area cleared and waste removed.','closed',$5),
     ($6,$2,$3,'toolbox_talk',$7,'Toolbox talk on working at height attended by 62 workers.','low','Attendance sheet filed.','closed',$5)`,
    [uuid(), companyId, marina.id, iso(-2), qs, uuid(), iso(-4)],
  );
  await db.query(
    `INSERT INTO incident_reports (id, company_id, project_id, incident_date, location, type, severity, description,
                                   immediate_action, status, reported_by, lost_time_days)
     VALUES ($1,$2,$3,$4,'Level 02 edge','near_miss','minor','Formwork ply fell from L2 edge; exclusion zone prevented injury.',
             'Area barricaded and edge protection reviewed.','investigating',$5,0)`,
    [uuid(), companyId, marina.id, iso(-6), qs],
  );

  // ---------------------------------------------------------- collaboration
  await db.query(
    `INSERT INTO documents (id, company_id, project_id, title, category, description, tags, status, visibility, current_version, owner_id)
     VALUES ($1,$2,$3,'Structural design basis report','technical','Design basis, loadings and durability requirements.',$4,'approved','client',0,$5)`,
    [uuid(), companyId, marina.id, JSON.stringify(['structure', 'design']), architect],
  );
  await db.query(
    `INSERT INTO rfis (id, company_id, project_id, number, subject, question, drawing_id, raised_by, assigned_to, due_date, status, priority, response, responded_at, responded_by)
     VALUES ($1,$2,$3,'RFI-001','Slab penetration at grid C','Confirm location and size of the 400mm service penetration adjacent to grid C.',$4,$5,$6,$7,'responded','high','Penetration confirmed at 400mm diameter, 600mm from grid C. Coordinate with post-tensioning.',$8,$9)`,
    [uuid(), companyId, marina.id, drawingId, site, architect, iso(3), isoAt(-2), architect],
  );
  await db.query(
    `INSERT INTO rfis (id, company_id, project_id, number, subject, question, raised_by, assigned_to, due_date, status, priority)
     VALUES ($1,$2,$3,'RFI-002','Facade bracket fixing detail','Clarify bracket embedment depth for the unitised system at slab edges.',$4,$5,$6,'open','medium')`,
    [uuid(), companyId, marina.id, site, architect, iso(6)],
  );

  const threadId = uuid();
  await db.query(
    'INSERT INTO project_threads (id, company_id, project_id, title, created_by) VALUES ($1,$2,$3,$4,$5)',
    [threadId, companyId, marina.id, 'Weekly coordination — structure', pm],
  );
  await db.query(
    `INSERT INTO messages (id, company_id, thread_id, sender_id, body) VALUES
     ($1,$2,$3,$4,'L2 pour is planned for Thursday pending consultant sign-off.'),
     ($5,$2,$3,$6,'Consultant confirmed the conditional inspection. Cover blocks corrected this morning.')`,
    [uuid(), companyId, threadId, pm, uuid(), site],
  );
  await db.query(
    `INSERT INTO project_announcements (id, company_id, project_id, title, body, audience, created_by)
     VALUES ($1,$2,$3,'Concrete pour scheduled Thursday','L2 slab pour will start at 06:00. Access to grid A–D restricted to essential personnel.','all',$4)`,
    [uuid(), companyId, marina.id, pm],
  );

  const approvalId = uuid();
  await db.query(
    `INSERT INTO approvals (id, company_id, project_id, entity_type, entity_id, title, status, requested_by, notes)
     VALUES ($1,$2,$3,'variation_order',$4,'Approve VO-001 additional waterproofing','pending',$5,'Submitted with revised detail and cost breakdown.')`,
    [approvalId, companyId, marina.id, uuid(), qs],
  );
  await db.query(
    `INSERT INTO approval_steps (id, company_id, approval_id, sequence, approver_user_id)
     VALUES ($1,$2,$3,1,$4)`,
    [uuid(), companyId, approvalId, admin],
  );

  const baselineTasks = await db.query<{ id: string; name: string; start_date: string; end_date: string; progress: string; status: string }>(
    'SELECT id, name, start_date, end_date, progress, status FROM project_tasks WHERE project_id = $1',
    [marina.id],
  );
  await db.query(
    `INSERT INTO project_baselines (id, company_id, project_id, name, snapshot, created_by)
     VALUES ($1,$2,$3,'Contract baseline',$4,$5)`,
    [uuid(), companyId, marina.id, JSON.stringify({ tasks: baselineTasks.rows }), pm],
  );

  await db.query(
    `INSERT INTO automation_rules (id, company_id, name, description, trigger_type, action_type, action_config, enabled, created_by)
     VALUES ($1,$2,'Notify project manager of overdue tasks','Emails the PM when the reminder is run.','milestone.overdue',
             'notify.user',$3,true,$4)`,
    [uuid(), companyId, JSON.stringify({ userId: pm, title: 'Overdue delivery items', body: 'Review the overdue tasks and milestones in Marina Bay Residences.' }), pm],
  );

  // Interchange project get minimal working data so the portfolio is not empty.
  await db.query(
    `INSERT INTO project_milestones (id, company_id, project_id, name, due_date, amount, status)
     VALUES ($1,$2,$3,'Bridge deck completion',$4,12000000,'pending')`,
    [uuid(), companyId, interchange.id, iso(90)],
  );
  const interchangeTask = uuid();
  await db.query(
    `INSERT INTO project_tasks (id, company_id, project_id, name, start_date, end_date, duration_days, progress, status, priority, sort_order)
     VALUES ($1,$2,$3,'Pier construction — span 3 to 6',$4,$5,90,35,'in_progress','high',1)`,
    [interchangeTask, companyId, interchange.id, iso(-60), iso(30)],
  );
  await db.query(
    `INSERT INTO project_tasks (id, company_id, project_id, name, start_date, end_date, duration_days, progress, status, priority, sort_order)
     VALUES ($1,$2,$3,'Deck segment erection',$4,$5,60,0,'planned','high',2)`,
    [uuid(), companyId, interchange.id, iso(31), iso(90)],
  );

  for (const userId of [admin, pm, qs, site, finance, architect]) {
    await db.query(
      `INSERT INTO notifications (id, company_id, user_id, title, body, kind, link)
       VALUES ($1,$2,$3,'Workspace initialised','Baseline projects, drawings and cost data are ready for review.','info','/settings')`,
      [uuid(), companyId, userId],
    );
  }

  console.log(`[seed] workspace ready: ${marina.name}, ${interchange.name}, ${projects[2].name}`);
  console.log('[seed] sample users (password from SEED_ADMIN_PASSWORD):');
  for (const email of ['pm@essenziat.dev', 'architect@essenziat.dev', 'qs@essenziat.dev', 'site@essenziat.dev', 'finance@essenziat.dev', 'client@essenziat.dev']) {
    console.log(`  - ${email}`);
  }
}

async function main() {
  await initDb();
  await runMigrations();
  await seedPermissions();

  const adminEmail = env.seed.adminEmail.toLowerCase();
  const existingCompany = await db.query<{ id: string }>(
    `SELECT c.id FROM companies c
       JOIN company_memberships m ON m.company_id = c.id
       JOIN users u ON u.id = m.user_id
      WHERE lower(u.email) = $1 AND c.is_sample = $2 LIMIT 1`,
    [adminEmail, !emptyMode && env.seed.sampleData],
  );

  if (existingCompany.rows[0]) {
    console.log('[seed] workspace already exists; nothing to do.');
    return;
  }

  const adminId = await ensureUser(adminEmail, 'Workspace Administrator', 'Company Owner');

  if (emptyMode || !env.seed.sampleData) {
    const workspace = await createWorkspace('My Company', false);
    await db.query(
      `INSERT INTO company_memberships (id, company_id, user_id, role_id, title, status)
       VALUES ($1,$2,$3,$4,'Company Owner','active')`,
      [uuid(), workspace.companyId, adminId, workspace.roleIds.company_owner],
    );
    console.log('[seed] empty workspace created.');
    console.log(`[seed] sign in with ${adminEmail} / ${password}`);
    return;
  }

  const workspace = await createWorkspace('Essenziat Construction Group', true);
  await db.query(
    `INSERT INTO company_memberships (id, company_id, user_id, role_id, title, status)
     VALUES ($1,$2,$3,$4,'Company Owner','active')`,
    [uuid(), workspace.companyId, adminId, workspace.roleIds.company_owner],
  );

  await seedSample(workspace.companyId, workspace.roleIds, adminId);

  // Complete the six-project showcase portfolio on a fresh workspace.
  const { loadShowcase } = await import('./showcase/load.js');
  await loadShowcase(workspace.companyId);

  console.log('[seed] ───────────────────────────────────────────────');
  console.log(`[seed] baseline records loaded into the workspace`);
  console.log(`[seed] admin: ${adminEmail} / ${password}`);
  console.log('[seed] ───────────────────────────────────────────────');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('[seed] failed:', error);
    process.exit(1);
  });
