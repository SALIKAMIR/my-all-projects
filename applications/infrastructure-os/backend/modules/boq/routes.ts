import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, hasPermission, isClientUser, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { calculateBoqItem, parseCsv, recalculateBoq } from './service.js';

const router = Router();
router.use(requireAuth);

const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

const itemSchema = z.object({
  itemNo: z.string().trim().max(40).optional().nullable(),
  description: z.string().trim().min(1).max(2000),
  category: z.string().trim().max(120).optional().nullable(),
  unit: z.string().trim().max(20).default('m2'),
  length: z.coerce.number().min(0).optional().nullable(),
  width: z.coerce.number().min(0).optional().nullable(),
  height: z.coerce.number().min(0).optional().nullable(),
  quantity: z.coerce.number().min(0).optional().nullable(),
  rate: z.coerce.number().min(0).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  formula: z.enum(['AREA', 'VOLUME', 'LENGTH', 'PERIMETER', 'MANUAL', 'COUNT']).default('MANUAL'),
  costCodeId: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  isGroup: z.boolean().default(false),
});

async function loadBoq(id: string, companyId: string) {
  const { rows } = await db.query<{ id: string; project_id: string; status: string; title: string; revision: string }>(
    'SELECT id, project_id, status, title, revision FROM boqs WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
    [id, companyId],
  );
  return rows[0] ?? null;
}

function assertEditable(boq: { status: string }, req: Parameters<typeof hasPermission>[0]) {
  if (['approved', 'archived'].includes(boq.status) && !hasPermission(req, 'boq.approve')) {
    throw forbidden('This BOQ is approved. Create a revision before editing quantities or rates.');
  }
  if (['approved', 'archived'].includes(boq.status)) {
    throw forbidden('Approved BOQs are locked. Create a revision to make changes.');
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    if (isClientUser(req)) throw forbidden();
    const { rows } = await db.query(
      `SELECT b.*, (SELECT COUNT(*) FROM boq_items i WHERE i.boq_id = b.id) AS item_count
         FROM boqs b WHERE b.project_id = $1 AND b.company_id = $2 AND b.deleted_at IS NULL
        ORDER BY b.created_at DESC`,
      [projectId, req.companyId],
    );
    res.json({ boqs: rows });
  }),
);

router.post(
  '/',
  requirePermission('boq.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        title: z.string().trim().min(2).max(200),
        description: z.string().trim().max(2000).optional().nullable(),
        taxPercent: z.coerce.number().min(0).max(100).default(5),
        currency: z.string().trim().length(3).default('INR'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);
    const id = uuid();
    const { rows } = await db.query(
      `INSERT INTO boqs (id, company_id, project_id, title, description, currency, tax_percent, created_by, totals)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        id,
        req.companyId,
        body.projectId,
        body.title,
        body.description ?? null,
        body.currency,
        body.taxPercent,
        req.user!.id,
        JSON.stringify({ subtotal: 0, tax: 0, total: 0, itemCount: 0 }),
      ],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'boq',
      entityId: id,
      summary: `Created BOQ ${body.title}`,
      ip: req.ip,
    });
    res.status(201).json({ boq: rows[0] });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    if (isClientUser(req)) throw forbidden();
    const items = await db.query(
      `SELECT i.*, c.name AS cost_code_name, m.label AS measurement_label
         FROM boq_items i
         LEFT JOIN cost_codes c ON c.id = i.cost_code_id
         LEFT JOIN measurements m ON m.id = i.measurement_id
        WHERE i.boq_id = $1 ORDER BY i.sort_order, i.item_no`,
      [req.params.id],
    );
    const estimates = await db.query(
      'SELECT * FROM estimates WHERE project_id = $1 ORDER BY created_at DESC',
      [boq.project_id],
    );
    res.json({
      boq,
      items: items.rows,
      estimates: estimates.rows,
      canEdit: !['approved', 'archived'].includes(boq.status) && hasPermission(req, 'boq.edit'),
      canApprove: hasPermission(req, 'boq.approve'),
      formulas: ['AREA', 'VOLUME', 'LENGTH', 'PERIMETER', 'MANUAL', 'COUNT'],
    });
  }),
);

router.patch(
  '/:id',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    const body = z
      .object({
        title: z.string().trim().min(2).max(200).optional(),
        description: z.string().trim().max(2000).optional().nullable(),
        taxPercent: z.coerce.number().min(0).max(100).optional(),
      })
      .parse(req.body);
    if (['approved', 'archived'].includes(boq.status)) {
      throw forbidden('Approved BOQs are locked. Create a revision to change them.');
    }
    const sets: string[] = [];
    const params: unknown[] = [];
    if (body.title) {
      params.push(body.title);
      sets.push(`title = $${params.length}`);
    }
    if (body.description !== undefined) {
      params.push(body.description);
      sets.push(`description = $${params.length}`);
    }
    if (body.taxPercent !== undefined) {
      params.push(body.taxPercent);
      sets.push(`tax_percent = $${params.length}`);
    }
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.params.id);
    await db.query(`UPDATE boqs SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`, params);
    await recalculateBoq(req.params.id, req.companyId!);
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/items',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    const body = itemSchema.parse(req.body);
    const id = await withTransaction(async (tx) => {
      const calc = calculateBoqItem({
        length: body.length,
        width: body.width,
        height: body.height,
        quantity: body.quantity,
        rate: body.rate,
        taxPercent: body.taxPercent,
        formula: body.formula,
        isGroup: body.isGroup,
      });
      const order = await tx.query<{ next: string }>(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM boq_items WHERE boq_id = $1',
        [req.params.id],
      );
      const newId = uuid();
      await tx.query(
        `INSERT INTO boq_items (id, company_id, boq_id, project_id, parent_id, item_no, description, category, unit,
                                length, width, height, quantity, rate, amount, tax_percent, total, cost_code_id,
                                formula, is_group, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [
          newId,
          req.companyId,
          req.params.id,
          boq.project_id,
          body.parentId ?? null,
          body.itemNo ?? String(Number(order.rows[0]?.next ?? 1)).padStart(3, '0'),
          body.description,
          body.category ?? null,
          body.unit,
          body.length ?? null,
          body.width ?? null,
          body.height ?? null,
          calc.quantity,
          body.rate,
          calc.amount,
          body.taxPercent,
          calc.total,
          body.costCodeId ?? null,
          body.formula,
          body.isGroup,
          Number(order.rows[0]?.next ?? 1),
        ],
      );
      await recalculateBoq(req.params.id, req.companyId!, tx);
      return newId;
    });
    res.status(201).json({ id });
  }),
);

router.post(
  '/:id/items/bulk',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    const body = z.object({ rows: z.array(itemSchema).min(1).max(500) }).parse(req.body);
    await withTransaction(async (tx) => {
      for (const row of body.rows) {
        const calc = calculateBoqItem({
          length: row.length,
          width: row.width,
          height: row.height,
          quantity: row.quantity,
          rate: row.rate,
          taxPercent: row.taxPercent,
          formula: row.formula,
          isGroup: row.isGroup,
        });
        const order = await tx.query<{ next: string }>(
          'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM boq_items WHERE boq_id = $1',
          [req.params.id],
        );
        await tx.query(
          `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, category, unit, length,
                                  width, height, quantity, rate, amount, tax_percent, total, formula, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            uuid(),
            req.companyId,
            req.params.id,
            boq.project_id,
            row.itemNo ?? String(Number(order.rows[0]?.next ?? 1)).padStart(3, '0'),
            row.description,
            row.category ?? null,
            row.unit,
            row.length ?? null,
            row.width ?? null,
            row.height ?? null,
            calc.quantity,
            row.rate,
            calc.amount,
            row.taxPercent,
            calc.total,
            row.formula,
            Number(order.rows[0]?.next ?? 1),
          ],
        );
      }
      await recalculateBoq(req.params.id, req.companyId!, tx);
    });
    res.status(201).json({ inserted: body.rows.length });
  }),
);

router.post(
  '/:id/import-xlsx',
  requirePermission('boq.edit'),
  spreadsheetUpload.single('file'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    if (!req.file) throw badRequest('Attach an .xlsx workbook');
    if (!req.file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw badRequest('Only .xlsx workbooks are supported here. Use CSV import for plain text files.');
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw badRequest('The workbook has no worksheet');

    const normalize = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const headerRow = sheet.getRow(1);
    const columns = new Map<string, number>();
    headerRow.eachCell((cell, index) => columns.set(normalize(cell.value), index));
    const pick = (names: string[]) => names.map((name) => columns.get(name)).find((index) => index !== undefined);
    const descriptionCol = pick(['description', 'itemdescription', 'particulars']);
    if (!descriptionCol) throw badRequest('The first sheet needs a "Description" column in row 1.');
    const col = (names: string[]) => pick(names);
    const cellText = (row: ExcelJS.Row, index: number | undefined) => (index ? String(row.getCell(index).text ?? '').trim() : '');
    const cellNumber = (row: ExcelJS.Row, index: number | undefined, fallback = 0) => {
      if (!index) return fallback;
      const raw = row.getCell(index).value;
      const parsed = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(/,/g, ''));
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    const rows: z.infer<typeof itemSchema>[] = [];
    let skipped = 0;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const description = cellText(row, descriptionCol);
      if (!description) return;
      const quantity = cellNumber(row, col(['quantity', 'qty']), 0);
      const rate = cellNumber(row, col(['rate', 'unitrate']), 0);
      const taxPercent = cellNumber(row, col(['taxpercent', 'tax', 'taxrate']), 0);
      if (quantity < 0 || rate < 0 || taxPercent < 0 || taxPercent > 100) {
        skipped += 1;
        return;
      }
      rows.push({
        itemNo: cellText(row, col(['itemno', 'item', 'no'])) || undefined,
        description,
        category: cellText(row, col(['category'])) || undefined,
        unit: cellText(row, col(['unit', 'uom'])) || 'no',
        quantity,
        rate,
        taxPercent,
        formula: (cellText(row, col(['formula'])) || 'MANUAL').toUpperCase(),
        length: cellNumber(row, col(['length']), 0) || undefined,
        width: cellNumber(row, col(['width']), 0) || undefined,
        height: cellNumber(row, col(['height']), 0) || undefined,
        isGroup: false,
      } as z.infer<typeof itemSchema>);
    });
    if (!rows.length) throw badRequest('No readable item rows were found below the header row');

    await withTransaction(async (tx) => {
      for (const row of rows.slice(0, 500)) {
        const calc = calculateBoqItem({
          length: row.length,
          width: row.width,
          height: row.height,
          quantity: row.quantity,
          rate: row.rate,
          taxPercent: row.taxPercent,
          formula: row.formula,
          isGroup: false,
        });
        const order = await tx.query<{ next: string }>(
          'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM boq_items WHERE boq_id = $1',
          [req.params.id],
        );
        await tx.query(
          `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, category, unit, length,
                                  width, height, quantity, rate, amount, tax_percent, total, formula, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            uuid(),
            req.companyId,
            req.params.id,
            boq.project_id,
            row.itemNo ?? String(Number(order.rows[0]?.next ?? 1)).padStart(3, '0'),
            row.description,
            row.category ?? null,
            row.unit,
            row.length ?? null,
            row.width ?? null,
            row.height ?? null,
            calc.quantity,
            row.rate,
            calc.amount,
            row.taxPercent,
            calc.total,
            row.formula,
            Number(order.rows[0]?.next ?? 1),
          ],
        );
      }
      await recalculateBoq(req.params.id, req.companyId!, tx);
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: String(boq.project_id),
      userId: req.user!.id,
      action: 'import',
      entityType: 'boq',
      entityId: req.params.id,
      summary: `Imported ${Math.min(rows.length, 500)} item(s) from ${req.file.originalname}`,
      ip: req.ip,
    });
    res.status(201).json({ inserted: Math.min(rows.length, 500), skipped });
  }),
);

router.patch(
  '/:id/items/:itemId',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);

    const existing = await db.query<Record<string, unknown>>(
      'SELECT * FROM boq_items WHERE id = $1 AND boq_id = $2',
      [req.params.itemId, req.params.id],
    );
    const item = existing.rows[0];
    if (!item) throw notFound('BOQ item not found');

    const body = itemSchema.partial().parse(req.body);
    const merged = {
      length: body.length !== undefined ? body.length : item.length === null ? null : Number(item.length),
      width: body.width !== undefined ? body.width : item.width === null ? null : Number(item.width),
      height: body.height !== undefined ? body.height : item.height === null ? null : Number(item.height),
      quantity: body.quantity !== undefined ? body.quantity : Number(item.quantity),
      rate: body.rate !== undefined ? body.rate : Number(item.rate),
      taxPercent: body.taxPercent !== undefined ? body.taxPercent : Number(item.tax_percent),
      formula: body.formula ?? (item.formula as string | null),
      isGroup: body.isGroup !== undefined ? body.isGroup : Boolean(item.is_group),
    };
    const calc = calculateBoqItem(merged);

    const map: Record<string, string> = {
      itemNo: 'item_no',
      description: 'description',
      category: 'category',
      unit: 'unit',
      length: 'length',
      width: 'width',
      height: 'height',
      rate: 'rate',
      costCodeId: 'cost_code_id',
      parentId: 'parent_id',
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    Object.entries(body).forEach(([key, value]) => {
      const column = map[key];
      if (!column) return;
      params.push(value === '' ? null : value);
      sets.push(`"${column}" = $${params.length}`);
    });
    params.push(calc.quantity);
    sets.push(`quantity = $${params.length}`);
    params.push(calc.amount);
    sets.push(`amount = $${params.length}`);
    params.push(calc.total);
    sets.push(`total = $${params.length}`);
    if (body.taxPercent !== undefined) {
      params.push(body.taxPercent);
      sets.push(`tax_percent = $${params.length}`);
    }
    if (body.formula !== undefined) {
      params.push(body.formula);
      sets.push(`formula = $${params.length}`);
    }
    sets.push('updated_at = now()');
    params.push(req.params.itemId);
    await db.query(`UPDATE boq_items SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
    const totals = await recalculateBoq(req.params.id, req.companyId!);
    res.json({ totals });
  }),
);

router.delete(
  '/:id/items/:itemId',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    await db.query('DELETE FROM boq_items WHERE id = $1 AND boq_id = $2', [req.params.itemId, req.params.id]);
    const totals = await recalculateBoq(req.params.id, req.companyId!);
    res.json({ deleted: true, totals });
  }),
);

router.post(
  '/:id/import',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    const body = z.object({ csv: z.string().min(1).max(500_000) }).parse(req.body);
    const rows = parseCsv(body.csv);
    if (rows.length < 2) throw badRequest('CSV needs a header row and at least one item row');
    const header = rows[0].map((cell) => cell.toLowerCase().replace(/[^a-z]/g, ''));
    const indexOf = (name: string) => header.indexOf(name);
    const descIndex = indexOf('description');
    if (descIndex === -1) throw badRequest('CSV must include a "description" column');

    let inserted = 0;
    await withTransaction(async (tx) => {
      for (const row of rows.slice(1)) {
        const description = row[descIndex];
        if (!description) continue;
        const readNumber = (name: string) => {
          const index = indexOf(name);
          if (index === -1) return null;
          const value = Number(row[index]);
          return Number.isFinite(value) ? value : null;
        };
        const formulaIndex = indexOf('formula');
        const formula = formulaIndex === -1 ? 'MANUAL' : row[formulaIndex].toUpperCase() || 'MANUAL';
        const calc = calculateBoqItem({
          length: readNumber('length'),
          width: readNumber('width'),
          height: readNumber('height'),
          quantity: readNumber('quantity') ?? 0,
          rate: readNumber('rate') ?? 0,
          taxPercent: readNumber('tax') ?? 0,
          formula: (['AREA', 'VOLUME', 'LENGTH', 'PERIMETER', 'MANUAL', 'COUNT'].includes(formula) ? formula : 'MANUAL') as
            | 'AREA'
            | 'VOLUME'
            | 'LENGTH'
            | 'PERIMETER'
            | 'MANUAL'
            | 'COUNT',
        });
        const unitIndex = indexOf('unit');
        const categoryIndex = indexOf('category');
        const itemNoIndex = indexOf('itemno');
        const order = await tx.query<{ next: string }>(
          'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM boq_items WHERE boq_id = $1',
          [req.params.id],
        );
        await tx.query(
          `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, category, unit, length,
                                  width, height, quantity, rate, amount, tax_percent, total, formula, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            uuid(),
            req.companyId,
            req.params.id,
            boq.project_id,
            itemNoIndex === -1 ? String(Number(order.rows[0]?.next ?? 1)).padStart(3, '0') : row[itemNoIndex] || null,
            description,
            categoryIndex === -1 ? null : row[categoryIndex] || null,
            unitIndex === -1 ? 'm2' : row[unitIndex] || 'm2',
            readNumber('length'),
            readNumber('width'),
            readNumber('height'),
            calc.quantity,
            readNumber('rate') ?? 0,
            calc.amount,
            readNumber('tax') ?? 0,
            calc.total,
            formula,
            Number(order.rows[0]?.next ?? 1),
          ],
        );
        inserted += 1;
      }
      await recalculateBoq(req.params.id, req.companyId!, tx);
    });
    res.status(201).json({ inserted });
  }),
);

router.post(
  '/:id/items/from-measurement',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    assertEditable(boq, req);
    const body = z
      .object({
        measurementId: z.string().uuid(),
        description: z.string().trim().max(500).optional(),
        rate: z.coerce.number().min(0).default(0),
      })
      .parse(req.body);

    const measurement = await db.query<{ id: string; label: string; kind: string; value: string; unit: string; project_id: string }>(
      'SELECT id, label, kind, value, unit, project_id FROM measurements WHERE id = $1 AND company_id = $2',
      [body.measurementId, req.companyId],
    );
    const source = measurement.rows[0];
    if (!source) throw notFound('Measurement not found');
    if (source.project_id !== boq.project_id) throw badRequest('Measurement belongs to a different project');

    const unit = source.kind === 'area' ? 'm2' : source.kind === 'volume' ? 'm3' : source.kind === 'count' ? 'no' : 'm';
    const id = uuid();
    await withTransaction(async (tx) => {
      const order = await tx.query<{ next: string }>(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM boq_items WHERE boq_id = $1',
        [req.params.id],
      );
      const calc = calculateBoqItem({ quantity: Number(source.value), rate: body.rate, formula: 'MANUAL' });
      await tx.query(
        `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, unit, quantity, rate, amount,
                                tax_percent, total, formula, measurement_id, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,'MANUAL',$12,$13)`,
        [
          id,
          req.companyId,
          req.params.id,
          boq.project_id,
          String(Number(order.rows[0]?.next ?? 1)).padStart(3, '0'),
          body.description ?? source.label,
          unit,
          calc.quantity,
          body.rate,
          calc.amount,
          calc.total,
          source.id,
          Number(order.rows[0]?.next ?? 1),
        ],
      );
      await tx.query('UPDATE measurements SET boq_item_id = $1 WHERE id = $2', [id, source.id]);
      await recalculateBoq(req.params.id, req.companyId!, tx);
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: String(boq.project_id),
      userId: req.user!.id,
      action: 'create',
      entityType: 'boq_item',
      entityId: id,
      summary: `Added measured quantity from ${source.label}`,
      ip: req.ip,
    });
    res.status(201).json({ itemId: id });
  }),
);

router.post(
  '/:id/recalculate',
  requirePermission('boq.edit'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    const totals = await recalculateBoq(req.params.id, req.companyId!);
    res.json({ totals });
  }),
);

router.post(
  '/:id/approve',
  requirePermission('boq.approve'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    if (boq.status === 'approved') throw conflict('This BOQ is already approved');
    const totals = await recalculateBoq(req.params.id, req.companyId!);
    await db.query(
      "UPDATE boqs SET status = 'approved', approved_at = now(), approved_by = $1, updated_at = now() WHERE id = $2",
      [req.user!.id, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(boq.project_id),
      userId: req.user!.id,
      action: 'approve',
      entityType: 'boq',
      entityId: req.params.id,
      summary: `Approved BOQ ${boq.title} (rev ${boq.revision})`,
      metadata: totals,
      ip: req.ip,
    });
    res.json({ approved: true, totals });
  }),
);

router.post(
  '/:id/revise',
  requirePermission('boq.create'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    const nextRevision = String.fromCharCode(String(boq.revision).charCodeAt(0) + 1);
    const newId = uuid();
    await withTransaction(async (tx) => {
      const source = await tx.query<Record<string, unknown>>('SELECT * FROM boqs WHERE id = $1', [req.params.id]);
      const row = source.rows[0];
      await tx.query(
        `INSERT INTO boqs (id, company_id, project_id, title, description, currency, status, revision, tax_percent,
                           totals, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10)`,
        [
          newId,
          req.companyId,
          boq.project_id,
          boq.title,
          row.description,
          row.currency,
          nextRevision,
          row.tax_percent,
          row.totals,
          req.user!.id,
        ],
      );
      const items = await tx.query<Record<string, unknown>>('SELECT * FROM boq_items WHERE boq_id = $1 ORDER BY sort_order', [
        req.params.id,
      ]);
      for (const item of items.rows) {
        await tx.query(
          `INSERT INTO boq_items (id, company_id, boq_id, project_id, item_no, description, category, unit, length,
                                  width, height, quantity, rate, amount, tax_percent, total, cost_code_id, formula,
                                  is_group, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
          [
            uuid(),
            req.companyId,
            newId,
            boq.project_id,
            item.item_no,
            item.description,
            item.category,
            item.unit,
            item.length,
            item.width,
            item.height,
            item.quantity,
            item.rate,
            item.amount,
            item.tax_percent,
            item.total,
            item.cost_code_id,
            item.formula,
            item.is_group,
            item.sort_order,
          ],
        );
      }
      await tx.query("UPDATE boqs SET status = 'revised', updated_at = now() WHERE id = $1", [req.params.id]);
      await recalculateBoq(newId, req.companyId!, tx);
    });
    await recordAudit({
      companyId: req.companyId,
      projectId: String(boq.project_id),
      userId: req.user!.id,
      action: 'create',
      entityType: 'boq',
      entityId: newId,
      summary: `Created revision ${nextRevision} of ${boq.title}`,
      ip: req.ip,
    });
    res.status(201).json({ boqId: newId, revision: nextRevision });
  }),
);

router.get(
  '/:id/export.csv',
  requirePermission('boq.export'),
  asyncHandler(async (req, res) => {
    const boq = await loadBoq(req.params.id, req.companyId!);
    if (!boq) throw notFound('BOQ not found');
    await assertProjectAccess(req, String(boq.project_id));
    const items = await db.query<Record<string, unknown>>(
      'SELECT * FROM boq_items WHERE boq_id = $1 ORDER BY sort_order',
      [req.params.id],
    );
    const header = ['Item', 'Description', 'Category', 'Unit', 'Length', 'Width', 'Height', 'Quantity', 'Rate', 'Amount', 'Tax %', 'Total', 'Formula'];
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [header.map(escape).join(',')];
    for (const item of items.rows) {
      lines.push(
        [
          item.item_no,
          item.description,
          item.category,
          item.unit,
          item.length,
          item.width,
          item.height,
          item.quantity,
          item.rate,
          item.amount,
          item.tax_percent,
          item.total,
          item.formula,
        ]
          .map(escape)
          .join(','),
      );
    }
    await recordAudit({
      companyId: req.companyId,
      projectId: String(boq.project_id),
      userId: req.user!.id,
      action: 'export',
      entityType: 'boq',
      entityId: req.params.id,
      summary: `Exported BOQ CSV`,
      ip: req.ip,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="boq-${boq.revision}.csv"`);
    res.send(lines.join('\n'));
  }),
);

export default router;
