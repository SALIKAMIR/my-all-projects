import { db, withTransaction } from '../client.js';
import { uuid } from '../../lib/crypto.js';
import { postStockMovement } from '../../modules/inventory/service.js';
import { exists, iso, isoAt } from './load-structure.js';
import { boqSubtotal, type ShowcaseProject } from './types.js';

interface Users {
  admin: string | null;
  pm: string | null;
  architect: string | null;
  qs: string | null;
  site: string | null;
  finance: string | null;
}

export interface RecordSummary {
  boqItems: number;
  purchases: number;
  receipts: number;
  inspections: number;
  safetyRecords: number;
  dprs: number;
  invoices: number;
  documents: number;
}

/**
 * Load commercial, supply-chain, site, quality and collaboration records for a
 * showcase project. Every insert is guarded by a natural key so running the
 * loader repeatedly adds nothing and never duplicates or deletes records.
 */
export async function loadProjectRecords(
  companyId: string,
  projectId: string,
  spec: ShowcaseProject,
  users: Users,
): Promise<RecordSummary> {
  const summary: RecordSummary = {
    boqItems: 0,
    purchases: 0,
    receipts: 0,
    inspections: 0,
    safetyRecords: 0,
    dprs: 0,
    invoices: 0,
    documents: 0,
  };

  // ------------------------------------------------------------ cost codes
  const costCodeIds = new Map<string, string>();
  for (const code of spec.costCodes) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM cost_codes WHERE project_id = $1 AND code = $2',
      [projectId, code.code],
    );
    let id = found.rows[0]?.id;
    if (!id) {
      id = uuid();
      await db.query('INSERT INTO cost_codes (id, company_id, project_id, code, name) VALUES ($1,$2,$3,$4,$5)', [
        id,
        companyId,
        projectId,
        code.code,
        code.name,
      ]);
    }
    costCodeIds.set(code.code, id);
    if (await exists('SELECT 1 FROM budgets WHERE project_id = $1 AND name = $2', [projectId, `${code.name} budget`])) continue;
    await db.query(
      `INSERT INTO budgets (id, company_id, project_id, cost_code_id, name, period, amount, created_by)
       VALUES ($1,$2,$3,$4,$5,'FY2026',$6,$7)`,
      [uuid(), companyId, projectId, id, `${code.name} budget`, code.budget, users.finance],
    );
  }

  // ------------------------------------------------------------------ BOQ
  let boqId: string | null = null;
  const existingBoq = await db.query<{ id: string }>(
    'SELECT id FROM boqs WHERE project_id = $1 AND title = $2 AND deleted_at IS NULL',
    [projectId, spec.boq.title],
  );
  boqId = existingBoq.rows[0]?.id ?? null;
  if (!boqId) {
    boqId = uuid();
    const subtotal = boqSubtotal(spec.boq.items);
    await db.query(
      `INSERT INTO boqs (id, company_id, project_id, title, description, currency, status, revision, tax_percent,
                         totals, created_by, approved_at, approved_by)
       VALUES ($1,$2,$3,$4,$5,'INR',$6,'A',5,$7,$8,$9,$10)`,
      [
        boqId,
        companyId,
        projectId,
        spec.boq.title,
        spec.boq.description,
        spec.boq.status,
        JSON.stringify({ subtotal, tax: subtotal * 0.05, total: subtotal * 1.05, itemCount: spec.boq.items.length }),
        users.qs,
        spec.boq.status === 'approved' ? isoAt(-20) : null,
        spec.boq.status === 'approved' ? users.admin : null,
      ],
    );
  }

  for (const [index, item] of spec.boq.items.entries()) {
    if (await exists('SELECT 1 FROM boq_items WHERE boq_id = $1 AND item_no = $2', [boqId, item.no])) continue;
    const amount = item.qty * item.rate;
    const tax = amount * 0.05;
    await db.query(
      `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, category, unit,
                              quantity, rate, amount, tax_percent, total, formula, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,5,$12,$13,$14)`,
      [
        uuid(),
        companyId,
        boqId,
        projectId,
        item.no,
        item.description,
        item.category,
        item.unit,
        item.qty,
        item.rate,
        amount,
        amount + tax,
        item.source === 'geometry' ? 'MANUAL' : 'MANUAL',
        index,
      ],
    );
    summary.boqItems += 1;
  }

  // ------------------------------------------------------- cost & expenses
  for (const expense of spec.expenses) {
    if (await exists('SELECT 1 FROM expenses WHERE project_id = $1 AND description = $2', [projectId, expense.description])) continue;
    await db.query(
      `INSERT INTO expenses (id, company_id, project_id, cost_code_id, description, vendor, amount, expense_date,
                             status, created_by, approved_by, approved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        uuid(),
        companyId,
        projectId,
        costCodeIds.get(expense.costCode) ?? null,
        expense.description,
        spec.suppliers.find((supplier) => supplier.key === expense.supplierKey)?.name ?? 'Approved supplier',
        expense.amount,
        iso(expense.offset),
        expense.status,
        users.finance,
        expense.status === 'approved' ? users.admin : null,
        expense.status === 'approved' ? isoAt(expense.offset + 1) : null,
      ],
    );
  }

  // ------------------------------------------------------ supply chain
  const supplierIds = new Map<string, string>();
  for (const supplier of spec.suppliers) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM suppliers WHERE company_id = $1 AND name = $2',
      [companyId, supplier.name],
    );
    let id = found.rows[0]?.id;
    if (!id) {
      id = uuid();
      await db.query(
        `INSERT INTO suppliers (id, company_id, name, category, email, phone, status, rating)
         VALUES ($1,$2,$3,$4,$5,'+971 4 000 0000','active',4.3)`,
        [id, companyId, supplier.name, supplier.category, supplier.email],
      );
    }
    supplierIds.set(supplier.key, id);
  }

  const materialIds = new Map<string, string>();
  for (const material of spec.materials) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM material_items WHERE company_id = $1 AND code = $2',
      [companyId, material.code],
    );
    let id = found.rows[0]?.id;
    if (!id) {
      id = uuid();
      await db.query(
        `INSERT INTO material_items (id, company_id, code, name, category, unit, reorder_level, unit_cost, tax_percent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,5)`,
        [id, companyId, material.code, material.name, material.category, material.unit, material.reorder, material.cost],
      );
    }
    materialIds.set(material.code, id);
  }

  const warehouseFound = await db.query<{ id: string }>(
    "SELECT id FROM warehouses WHERE project_id = $1 AND type = 'site' ORDER BY created_at LIMIT 1",
    [projectId],
  );
  let warehouseId = warehouseFound.rows[0]?.id;
  if (!warehouseId) {
    warehouseId = uuid();
    await db.query(
      'INSERT INTO warehouses (id, company_id, project_id, name, location, type, custodian_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [warehouseId, companyId, projectId, `${spec.name} — Site Store`, spec.address, 'site', users.site],
    );
  }

  for (const material of spec.materials) {
    if (!material.stock) continue;
    const itemId = materialIds.get(material.code);
    if (!itemId) continue;
    const balance = await db.query<{ quantity: string }>(
      'SELECT quantity FROM stock_balances WHERE warehouse_id = $1 AND item_id = $2',
      [warehouseId, itemId],
    );
    if (balance.rows[0] && Number(balance.rows[0].quantity) > 0) continue;
    await withTransaction(async (tx) => {
      await postStockMovement(tx, {
        companyId,
        projectId,
        warehouseId: warehouseId!,
        itemId,
        type: 'receipt',
        quantity: material.stock!,
        unitCost: material.cost,
        referenceType: 'opening',
        referenceId: `showcase-${spec.code}-${material.code}`,
        note: 'Opening balance for showcase records',
        userId: users.site,
      });
    });
  }

  for (const purchase of spec.purchases) {
    if (await exists('SELECT 1 FROM purchase_orders WHERE company_id = $1 AND number = $2', [companyId, purchase.number])) continue;
    const supplierId = supplierIds.get(purchase.supplierKey);
    if (!supplierId) continue;
    const subtotal = purchase.items.reduce((sum, item) => sum + item.qty * item.rate, 0);
    const tax = subtotal * 0.05;
    const poId = uuid();
    await db.query(
      `INSERT INTO purchase_orders (id, company_id, project_id, number, supplier_id, order_date, expected_date, currency,
                                    subtotal, tax_amount, total, status, approved_by, approved_at, created_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'INR',$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        poId,
        companyId,
        projectId,
        purchase.number,
        supplierId,
        iso(-25),
        iso(purchase.expectedOffset),
        subtotal,
        tax,
        subtotal + tax,
        purchase.status,
        users.admin,
        isoAt(-24),
        users.pm,
        `${spec.name} material supply`,
      ],
    );
    const lineIds: { id: string; itemId: string; quantity: number; rate: number }[] = [];
    for (const [index, item] of purchase.items.entries()) {
      const lineId = uuid();
      const itemId = materialIds.get(item.materialCode);
      if (!itemId) continue;
      await db.query(
        `INSERT INTO purchase_order_lines (id, company_id, purchase_order_id, item_id, description, unit, quantity,
                                          rate, amount, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [lineId, companyId, poId, itemId, item.description, item.unit, item.qty, item.rate, item.qty * item.rate, index],
      );
      lineIds.push({ id: lineId, itemId, quantity: item.qty, rate: item.rate });
    }
    summary.purchases += 1;

    if (purchase.received && lineIds.length) {
      const grnNumber = `GRN-${purchase.number.replace('PO-', '')}`;
      if (!(await exists('SELECT 1 FROM goods_receipts WHERE company_id = $1 AND number = $2', [companyId, grnNumber]))) {
        await withTransaction(async (tx) => {
          const receiptId = uuid();
          await tx.query(
            `INSERT INTO goods_receipts (id, company_id, project_id, purchase_order_id, warehouse_id, number,
                                         received_date, received_by, notes)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Showcase delivery received in full')`,
            [receiptId, companyId, projectId, poId, warehouseId, grnNumber, iso(-4), users.site],
          );
          for (const line of lineIds) {
            await tx.query(
              `INSERT INTO goods_receipt_lines (id, company_id, goods_receipt_id, purchase_order_line_id, item_id,
                                               quantity, unit_cost)
               VALUES ($1,$2,$3,$4,$5,$6,$7)`,
              [uuid(), companyId, receiptId, line.id, line.itemId, line.quantity, line.rate],
            );
            await tx.query('UPDATE purchase_order_lines SET quantity_received = $1 WHERE id = $2', [line.quantity, line.id]);
            await postStockMovement(tx, {
              companyId,
              projectId,
              warehouseId: warehouseId!,
              itemId: line.itemId,
              type: 'receipt',
              quantity: line.quantity,
              unitCost: line.rate,
              referenceType: 'goods_receipt',
              referenceId: receiptId,
              note: `Received against ${purchase.number}`,
              userId: users.site,
            });
          }
        });
        summary.receipts += 1;
      }
    }
  }

  // -------------------------------------------------------------- contracts
  for (const contract of spec.contracts) {
    if (await exists('SELECT 1 FROM contracts WHERE project_id = $1 AND number = $2', [projectId, contract.number])) continue;
    await db.query(
      `INSERT INTO contracts (id, company_id, project_id, number, title, type, counterparty, value, start_date, end_date,
                             retention_percent, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,5,$11)`,
      [uuid(), companyId, projectId, contract.number, contract.title, contract.type, contract.counterparty, contract.value,
        iso(spec.start), iso(spec.end), contract.status],
    );
  }

  // ---------------------------------------------------------------- finance
  const mainContract = await db.query<{ id: string }>(
    'SELECT id FROM contracts WHERE project_id = $1 ORDER BY value DESC LIMIT 1',
    [projectId],
  );
  const receivableNumber = `INV-${spec.code}-001`;
  if (!(await exists('SELECT 1 FROM invoices WHERE company_id = $1 AND direction = $2 AND number = $3', [companyId, 'receivable', receivableNumber]))) {
    const amount = Math.round(spec.contractValue * 0.12);
    const invoiceId = uuid();
    await db.query(
      `INSERT INTO invoices (id, company_id, project_id, direction, number, counterparty, contract_id, issue_date, due_date,
                             amount, tax_amount, retention_percent, status, amount_paid, created_by, approved_by, approved_at)
       VALUES ($1,$2,$3,'receivable',$4,$5,$6,$7,$8,$9,0,5,'partially_paid',$10,$11,$12,$13)`,
      [
        invoiceId,
        companyId,
        projectId,
        receivableNumber,
        spec.client,
        mainContract.rows[0]?.id ?? null,
        iso(-35),
        iso(-5),
        amount,
        Math.round(amount * 0.5),
        users.finance,
        users.admin,
        isoAt(-33),
      ],
    );
    await db.query(
      `INSERT INTO invoice_lines (id, company_id, invoice_id, description, quantity, unit, rate, amount, sort_order)
       VALUES ($1,$2,$3,'Interim payment certificate — measured works',1,'cert',$4,$4,0)`,
      [uuid(), companyId, invoiceId, amount],
    );
    const paymentExists = await exists('SELECT 1 FROM payments WHERE invoice_id = $1', [invoiceId]);
    if (!paymentExists) {
      await db.query(
        `INSERT INTO payments (id, company_id, invoice_id, amount, method, reference, paid_at, recorded_by)
         VALUES ($1,$2,$3,$4,'bank_transfer',$5,$6,$7)`,
        [uuid(), companyId, invoiceId, Math.round(amount * 0.5), `TT-${spec.code}-001`, iso(-12), users.finance],
      );
    }
    summary.invoices += 1;
  }

  const payableNumber = `BIL-${spec.code}-001`;
  if (!(await exists('SELECT 1 FROM invoices WHERE company_id = $1 AND direction = $2 AND number = $3', [companyId, 'payable', payableNumber]))) {
    const amount = Math.round(spec.contractValue * 0.05);
    const invoiceId = uuid();
    await db.query(
      `INSERT INTO invoices (id, company_id, project_id, direction, number, counterparty, contract_id, issue_date, due_date,
                             amount, tax_amount, status, created_by, approved_by, approved_at)
       VALUES ($1,$2,$3,'payable',$4,$5,$6,$7,$8,$9,$10,'approved',$11,$12,$13)`,
      [
        invoiceId,
        companyId,
        projectId,
        payableNumber,
        spec.suppliers[0]?.name ?? 'Approved subcontractor',
        mainContract.rows[0]?.id ?? null,
        iso(-22),
        iso(8),
        amount,
        Math.round(amount * 0.05),
        users.finance,
        users.admin,
        isoAt(-20),
      ],
    );
    summary.invoices += 1;
  }

  // ------------------------------------------------------------------- site
  const siteFound = await db.query<{ id: string }>('SELECT id FROM sites WHERE project_id = $1 ORDER BY name LIMIT 1', [projectId]);
  let siteId = siteFound.rows[0]?.id;
  if (!siteId) {
    siteId = uuid();
    await db.query(
      `INSERT INTO sites (id, company_id, project_id, name, location, supervisor_user_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,'active')`,
      [siteId, companyId, projectId, `${spec.name} Site Office`, spec.address, users.site],
    );
  }

  for (const dpr of spec.dprs) {
    const clientUuid = `showcase-${spec.code}-${dpr.offset}`;
    if (await exists('SELECT 1 FROM daily_progress_reports WHERE company_id = $1 AND client_uuid = $2', [companyId, clientUuid])) continue;
    const dprId = uuid();
    await db.query(
      `INSERT INTO daily_progress_reports (id, company_id, project_id, site_id, report_date, weather, temperature_c,
                                           workforce_count, work_completed, work_in_progress, delays, issues,
                                           engineer_user_id, status, supervisor_verified_by, verified_at, client_uuid, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,33,$7,$8,'Following the approved look-ahead programme',$9,NULL,$10,$11,$12,$13,$14,$10)`,
      [
        dprId,
        companyId,
        projectId,
        siteId,
        iso(dpr.offset),
        dpr.weather,
        dpr.workforce,
        dpr.completed,
        dpr.delays,
        users.site,
        dpr.status,
        dpr.status === 'verified' ? users.pm : null,
        dpr.status === 'verified' ? isoAt(dpr.offset) : null,
        clientUuid,
      ],
    );
    for (const [category, count] of [
      ['Skilled trades', Math.round(dpr.workforce * 0.45)],
      ['General labour', Math.round(dpr.workforce * 0.35)],
      ['Technical staff', Math.round(dpr.workforce * 0.2)],
    ] as [string, number][]) {
      await db.query(
        'INSERT INTO dpr_labour_entries (id, company_id, dpr_id, worker_category, count, hours) VALUES ($1,$2,$3,$4,$5,9)',
        [uuid(), companyId, dprId, category, count],
      );
    }
    summary.dprs += 1;
  }

  // Labour and attendance (company scoped workers, project scoped attendance).
  const workerIds: string[] = [];
  for (let index = 0; index < spec.equipment.length + 4; index += 1) {
    const code = `${spec.code}-W${index + 1}`;
    const found = await db.query<{ id: string }>('SELECT id FROM labour_workers WHERE company_id = $1 AND code = $2', [companyId, code]);
    let workerId = found.rows[0]?.id;
    if (!workerId) {
      workerId = uuid();
      const names = ['Rahul Kumar', 'Mohammed Aslam', 'Suresh Patel', 'Ajith Singh', 'Bilal Ahmed', 'Deepak Rai', 'Joseph Mwangi'];
      const skills = ['Steel fixer', 'Carpenter', 'Mason', 'Electrician', 'Plumber', 'General labour', 'Scaffolder'];
      await db.query(
        `INSERT INTO labour_workers (id, company_id, code, full_name, skill, daily_rate, status, joined_date)
         VALUES ($1,$2,$3,$4,$5,$6,'active',$7)`,
        [workerId, companyId, code, names[index % names.length], skills[index % skills.length], 85 + index * 5, iso(-90)],
      );
    }
    workerIds.push(workerId);
  }
  for (const offset of [-1, -2]) {
    for (const workerId of workerIds) {
      await db.query(
        `INSERT INTO attendance (id, company_id, project_id, worker_id, work_date, status, hours, overtime_hours, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'present',9,$6,$7) ON CONFLICT DO NOTHING`,
        [uuid(), companyId, projectId, workerId, iso(offset), offset === -1 ? 1 : 0, users.site],
      );
    }
  }

  for (const machine of spec.equipment) {
    const found = await db.query<{ id: string }>('SELECT id FROM equipment WHERE company_id = $1 AND code = $2', [companyId, machine.code]);
    let equipmentId = found.rows[0]?.id;
    if (!equipmentId) {
      equipmentId = uuid();
      await db.query(
        `INSERT INTO equipment (id, company_id, code, name, type, ownership, hourly_rate, status)
         VALUES ($1,$2,$3,$4,$5,'owned',$6,$7)`,
        [equipmentId, companyId, machine.code, machine.name, machine.type, machine.rate, machine.status],
      );
    }
    for (const offset of [-1, -2]) {
      const hasLog = await exists(
        'SELECT 1 FROM equipment_usage_logs WHERE project_id = $1 AND equipment_id = $2 AND usage_date = $3',
        [projectId, equipmentId, iso(offset)],
      );
      if (hasLog) continue;
      await db.query(
        `INSERT INTO equipment_usage_logs (id, company_id, project_id, equipment_id, usage_date, hours, fuel_litres,
                                           cost, created_by)
         VALUES ($1,$2,$3,$4,$5,8,38,$6,$7)`,
        [uuid(), companyId, projectId, equipmentId, iso(offset), machine.rate * 8, users.site],
      );
    }
  }

  // -------------------------------------------------------- quality & safety
  const templateFound = await db.query<{ id: string }>(
    "SELECT id FROM inspection_templates WHERE company_id = $1 AND name = 'Showcase work inspection' LIMIT 1",
    [companyId],
  );
  let templateId = templateFound.rows[0]?.id;
  if (!templateId) {
    templateId = uuid();
    await db.query(
      `INSERT INTO inspection_templates (id, company_id, name, discipline, description, checklist,
                                         requires_professional_validation, created_by)
       VALUES ($1,$2,'Showcase work inspection','civil','Standard workmanship inspection checklist.',
               $3,true,$4)`,
      [
        templateId,
        companyId,
        JSON.stringify([
          { item: 'Work matches the approved drawing and specification', category: 'Documentation' },
          { item: 'Materials are approved and traceable', category: 'Materials' },
          { item: 'Workmanship within stated tolerance', category: 'Workmanship' },
          { item: 'Access and safety provisions in place', category: 'Safety' },
        ]),
        users.qs,
      ],
    );
  }

  for (const inspection of spec.quality.inspections) {
    if (await exists('SELECT 1 FROM inspections WHERE project_id = $1 AND number = $2', [projectId, inspection.number])) continue;
    const id = uuid();
    await db.query(
      `INSERT INTO inspections (id, company_id, project_id, template_id, number, title, location, scheduled_date,
                                inspector_user_id, status, result, notes, completed_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        id,
        companyId,
        projectId,
        templateId,
        inspection.number,
        inspection.title,
        inspection.location,
        iso(inspection.offset),
        users.qs,
        inspection.status,
        inspection.result,
        inspection.result === 'conditional' ? 'Conditional release with a follow-up corrective action.' : null,
        inspection.status === 'completed' ? isoAt(inspection.offset) : null,
        users.site,
      ],
    );
    for (const [index, item] of [
      ['Work matches the approved drawing and specification', 'Documentation'],
      ['Materials are approved and traceable', 'Materials'],
      ['Workmanship within stated tolerance', 'Workmanship'],
      ['Access and safety provisions in place', 'Safety'],
    ].entries()) {
      await db.query(
        `INSERT INTO inspection_results (id, company_id, inspection_id, checklist_item, category, result, comment, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          uuid(),
          companyId,
          id,
          item[0],
          item[1],
          inspection.result === 'conditional' && index === 2 ? 'conditional' : inspection.status === 'completed' ? 'pass' : 'pending',
          inspection.result === 'conditional' && index === 2 ? 'Rectified before release.' : null,
          index,
        ],
      );
    }
    summary.inspections += 1;
  }

  for (const ncr of spec.quality.ncrs) {
    if (await exists('SELECT 1 FROM non_conformance_reports WHERE project_id = $1 AND number = $2', [projectId, ncr.number])) continue;
    const id = uuid();
    await db.query(
      `INSERT INTO non_conformance_reports (id, company_id, project_id, number, title, description, severity, status,
                                           raised_by, raised_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, companyId, projectId, ncr.number, ncr.title, ncr.description, ncr.severity, ncr.status, users.qs, isoAt(-5)],
    );
    await db.query(
      `INSERT INTO corrective_actions (id, company_id, project_id, ncr_id, description, assignee_user_id, due_date, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'in_progress')`,
      [
        uuid(),
        companyId,
        projectId,
        id,
        'Correct the deviation, re-inspect the affected area and submit evidence.',
        users.site,
        iso(7),
      ],
    );
  }

  for (const record of spec.safety) {
    if (await exists('SELECT 1 FROM safety_records WHERE project_id = $1 AND description = $2', [projectId, record.description])) continue;
    await db.query(
      `INSERT INTO safety_records (id, company_id, project_id, type, record_date, description, severity, action,
                                   status, reported_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [uuid(), companyId, projectId, record.type, iso(record.offset), record.description, record.severity, record.action, record.status, users.site],
    );
    summary.safetyRecords += 1;
  }

  // -------------------------------------------------------- collaboration
  for (const document of spec.documents) {
    if (await exists('SELECT 1 FROM documents WHERE project_id = $1 AND title = $2', [projectId, document.title])) continue;
    await db.query(
      `INSERT INTO documents (id, company_id, project_id, title, category, description, tags, status, visibility,
                              current_version, owner_id)
       VALUES ($1,$2,$3,$4,$5,$6,'[]',$7,$8,0,$9)`,
      [
        uuid(),
        companyId,
        projectId,
        document.title,
        document.category,
        document.description,
        document.status,
        document.visibility ?? 'internal',
        users.architect,
      ],
    );
    summary.documents += 1;
  }

  for (const rfi of spec.rfis) {
    if (await exists('SELECT 1 FROM rfis WHERE project_id = $1 AND number = $2', [projectId, rfi.number])) continue;
    await db.query(
      `INSERT INTO rfis (id, company_id, project_id, number, subject, question, raised_by, assigned_to, due_date,
                         status, priority, response, responded_at, responded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        uuid(),
        companyId,
        projectId,
        rfi.number,
        rfi.subject,
        rfi.question,
        users.site,
        users.architect,
        iso(rfi.offset + 7),
        rfi.status,
        rfi.priority,
        rfi.status === 'responded' ? 'Confirmed by the design team; proceed in accordance with the clarified detail.' : null,
        rfi.status === 'responded' ? isoAt(rfi.offset + 2) : null,
        rfi.status === 'responded' ? users.architect : null,
      ],
    );
  }

  for (const approval of spec.approvals) {
    if (await exists('SELECT 1 FROM approvals WHERE project_id = $1 AND title = $2', [projectId, approval.title])) continue;
    const id = uuid();
    await db.query(
      `INSERT INTO approvals (id, company_id, project_id, entity_type, entity_id, title, status, requested_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
      [id, companyId, projectId, approval.entityType, uuid(), approval.title, users.pm, approval.notes],
    );
    await db.query(
      'INSERT INTO approval_steps (id, company_id, approval_id, sequence, approver_user_id) VALUES ($1,$2,$3,1,$4)',
      [uuid(), companyId, id, users.admin],
    );
  }

  return summary;
}
