import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { nextDocumentNumber } from '../inventory/service.js';

const router = Router();
router.use(requireAuth);

const lineSchema = z.object({
  itemId: z.string().uuid().optional().nullable(),
  description: z.string().trim().min(1).max(500),
  unit: z.string().trim().max(20).default('no'),
  quantity: z.coerce.number().positive(),
  rate: z.coerce.number().min(0).default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
});

router.get(
  '/overview',
  requirePermission('procurement.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const [orders, requisitions, suppliers, quotations] = await Promise.all([
      db.query(
        `SELECT po.*, s.name AS supplier_name,
                (SELECT COUNT(*) FROM purchase_order_lines l WHERE l.purchase_order_id = po.id) AS line_count
           FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
          WHERE po.project_id = $1 AND po.company_id = $2 ORDER BY po.created_at DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT pr.*, (SELECT COUNT(*) FROM purchase_requisition_lines l WHERE l.requisition_id = pr.id) AS line_count
           FROM purchase_requisitions pr
          WHERE pr.project_id = $1 AND pr.company_id = $2 ORDER BY pr.created_at DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT s.*, (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id) AS order_count
           FROM suppliers s WHERE s.company_id = $1 ORDER BY s.name`,
        [req.companyId],
      ),
      db.query(
        `SELECT q.*, s.name AS supplier_name FROM supplier_quotations q
           JOIN suppliers s ON s.id = q.supplier_id
          WHERE q.project_id = $1 AND q.company_id = $2 ORDER BY q.received_date DESC`,
        [projectId, req.companyId],
      ),
    ]);
    const committed = orders.rows
      .filter((row) => ['approved', 'sent', 'partially_received', 'received'].includes(String(row.status)))
      .reduce((sum, row) => sum + Number(row.total), 0);
    res.json({
      orders: orders.rows,
      requisitions: requisitions.rows,
      suppliers: suppliers.rows,
      quotations: quotations.rows,
      summary: {
        committedValue: committed,
        openRequisitions: requisitions.rows.filter((row) => row.status === 'submitted').length,
        pendingApproval: orders.rows.filter((row) => row.status === 'submitted').length,
      },
    });
  }),
);

router.post(
  '/requisitions',
  requirePermission('procurement.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        justification: z.string().max(2000).optional().nullable(),
        lines: z.array(lineSchema).min(1, 'Add at least one line item'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);

    const id = await withTransaction(async (tx) => {
      const number = await nextDocumentNumber(tx, 'purchase_requisitions', req.companyId!, 'REQ');
      const newId = uuid();
      await tx.query(
        `INSERT INTO purchase_requisitions (id, company_id, project_id, number, requested_by, required_date, justification)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [newId, req.companyId, body.projectId, number, req.user!.id, body.requiredDate ?? null, body.justification ?? null],
      );
      for (const [index, line] of body.lines.entries()) {
        await tx.query(
          `INSERT INTO purchase_requisition_lines (id, company_id, requisition_id, item_id, description, unit, quantity,
                                                   estimated_rate, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [uuid(), req.companyId, newId, line.itemId ?? null, line.description, line.unit, line.quantity, line.rate, index],
        );
      }
      return newId;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'purchase_requisition',
      entityId: id,
      summary: 'Raised purchase requisition',
      ip: req.ip,
    });
    res.status(201).json({ requisitionId: id });
  }),
);

router.post(
  '/requisitions/:id/approve',
  requirePermission('procurement.approve'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{ project_id: string; number: string; status: string }>(
      'SELECT project_id, number, status FROM purchase_requisitions WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const requisition = rows[0];
    if (!requisition) throw notFound('Requisition not found');
    await assertProjectAccess(req, String(requisition.project_id));
    if (!['draft', 'submitted'].includes(requisition.status)) {
      throw conflict('Only draft or submitted requisitions can be approved');
    }
    await db.query(
      "UPDATE purchase_requisitions SET status = 'approved', approved_by = $1, approved_at = now(), updated_at = now() WHERE id = $2",
      [req.user!.id, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(requisition.project_id),
      userId: req.user!.id,
      action: 'approve',
      entityType: 'purchase_requisition',
      entityId: req.params.id,
      summary: `Approved requisition ${requisition.number}`,
      ip: req.ip,
    });
    res.json({ approved: true });
  }),
);

router.post(
  '/requisitions/:id/convert',
  requirePermission('procurement.create'),
  asyncHandler(async (req, res) => {
    const body = z.object({ supplierId: z.string().uuid(), expectedDate: z.string().optional().nullable() }).parse(req.body);
    const poId = await withTransaction(async (tx) => {
      const reqResult = await tx.query<{ project_id: string; status: string; number: string }>(
        'SELECT project_id, status, number FROM purchase_requisitions WHERE id = $1 AND company_id = $2',
        [req.params.id, req.companyId],
      );
      const requisition = reqResult.rows[0];
      if (!requisition) throw notFound('Requisition not found');
      if (requisition.status !== 'approved') throw conflict('Approve the requisition before converting it');

      const supplier = await tx.query('SELECT 1 FROM suppliers WHERE id = $1 AND company_id = $2', [
        body.supplierId,
        req.companyId,
      ]);
      if (!supplier.rows.length) throw badRequest('Supplier not found');

      const lines = await tx.query<{ item_id: string | null; description: string; unit: string; quantity: string; estimated_rate: string }>(
        'SELECT * FROM purchase_requisition_lines WHERE requisition_id = $1 ORDER BY sort_order',
        [req.params.id],
      );
      const number = await nextDocumentNumber(tx, 'purchase_orders', req.companyId!, 'PO');
      const id = uuid();
      let subtotal = 0;
      const computed = lines.rows.map((line) => {
        const amount = Number(line.quantity) * Number(line.estimated_rate);
        subtotal += amount;
        return { ...line, amount };
      });
      await tx.query(
        `INSERT INTO purchase_orders (id, company_id, project_id, number, supplier_id, requisition_id,
                                      expected_date, subtotal, tax_amount, total, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$8,'draft',$9)`,
        [
          id,
          req.companyId,
          requisition.project_id,
          number,
          body.supplierId,
          req.params.id,
          body.expectedDate ?? null,
          subtotal,
          req.user!.id,
        ],
      );
      for (const [index, line] of computed.entries()) {
        await tx.query(
          `INSERT INTO purchase_order_lines (id, company_id, purchase_order_id, item_id, description, unit, quantity, rate, amount, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [uuid(), req.companyId, id, line.item_id, line.description, line.unit, line.quantity, line.estimated_rate, line.amount, index],
        );
      }
      await tx.query("UPDATE purchase_requisitions SET status = 'converted', updated_at = now() WHERE id = $1", [req.params.id]);
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'purchase_order',
      entityId: poId,
      summary: 'Converted requisition to purchase order',
      ip: req.ip,
    });
    res.status(201).json({ purchaseOrderId: poId });
  }),
);

router.post(
  '/orders',
  requirePermission('procurement.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        supplierId: z.string().uuid(),
        expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        notes: z.string().max(2000).optional().nullable(),
        lines: z.array(lineSchema).min(1, 'A purchase order must have at least one line item'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);

    const orderId = await withTransaction(async (tx) => {
      const supplier = await tx.query('SELECT 1 FROM suppliers WHERE id = $1 AND company_id = $2', [
        body.supplierId,
        req.companyId,
      ]);
      if (!supplier.rows.length) throw badRequest('Supplier not found in this workspace');
      const number = await nextDocumentNumber(tx, 'purchase_orders', req.companyId!, 'PO');
      const id = uuid();
      let subtotal = 0;
      let taxTotal = 0;
      const lines = body.lines.map((line) => {
        const amount = line.quantity * line.rate;
        const tax = (amount * line.taxPercent) / 100;
        subtotal += amount;
        taxTotal += tax;
        return { ...line, amount };
      });
      await tx.query(
        `INSERT INTO purchase_orders (id, company_id, project_id, number, supplier_id, expected_date, subtotal,
                                      tax_amount, total, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'draft',$10,$11)`,
        [id, req.companyId, body.projectId, number, body.supplierId, body.expectedDate ?? null, subtotal, taxTotal, subtotal + taxTotal, body.notes ?? null, req.user!.id],
      );
      for (const [index, line] of lines.entries()) {
        await tx.query(
          `INSERT INTO purchase_order_lines (id, company_id, purchase_order_id, item_id, description, unit, quantity, rate, amount, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [uuid(), req.companyId, id, line.itemId ?? null, line.description, line.unit, line.quantity, line.rate, line.amount, index],
        );
      }
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'purchase_order',
      entityId: orderId,
      summary: 'Created purchase order',
      ip: req.ip,
    });
    res.status(201).json({ purchaseOrderId: orderId });
  }),
);

router.get(
  '/orders/:id',
  requirePermission('procurement.view'),
  asyncHandler(async (req, res) => {
    const order = await db.query<{ project_id: string }>(
      'SELECT project_id FROM purchase_orders WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!order.rows[0]) throw notFound('Purchase order not found');
    await assertProjectAccess(req, String(order.rows[0].project_id));
    const [rows, lines, receipts] = await Promise.all([
      db.query(
        `SELECT po.*, s.name AS supplier_name FROM purchase_orders po
           JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = $1`,
        [req.params.id],
      ),
      db.query(
        `SELECT l.*, mi.name AS item_name, mi.unit AS item_unit FROM purchase_order_lines l
           LEFT JOIN material_items mi ON mi.id = l.item_id
          WHERE l.purchase_order_id = $1 ORDER BY l.sort_order`,
        [req.params.id],
      ),
      db.query(
        `SELECT gr.*, w.name AS warehouse_name FROM goods_receipts gr
           JOIN warehouses w ON w.id = gr.warehouse_id
          WHERE gr.purchase_order_id = $1 ORDER BY gr.received_date DESC`,
        [req.params.id],
      ),
    ]);
    res.json({ order: rows.rows[0], lines: lines.rows, receipts: receipts.rows });
  }),
);

router.post(
  '/orders/:id/approve',
  requirePermission('procurement.approve'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{ project_id: string; number: string; status: string; total: string }>(
      'SELECT project_id, number, status, total FROM purchase_orders WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const order = rows[0];
    if (!order) throw notFound('Purchase order not found');
    await assertProjectAccess(req, String(order.project_id));
    if (!['draft', 'submitted'].includes(order.status)) throw conflict('This purchase order cannot be approved now');
    const lineCount = await db.query('SELECT COUNT(*)::text AS count FROM purchase_order_lines WHERE purchase_order_id = $1', [
      req.params.id,
    ]);
    if (Number(lineCount.rows[0]?.count ?? 0) === 0) throw badRequest('A purchase order must have line items');
    await db.query(
      "UPDATE purchase_orders SET status = 'approved', approved_by = $1, approved_at = now(), updated_at = now() WHERE id = $2",
      [req.user!.id, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(order.project_id),
      userId: req.user!.id,
      action: 'approve',
      entityType: 'purchase_order',
      entityId: req.params.id,
      summary: `Approved purchase order ${order.number} (${order.total})`,
      ip: req.ip,
    });
    res.json({ approved: true });
  }),
);

router.post(
  '/orders/:id/send',
  requirePermission('procurement.edit'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{ project_id: string; status: string; number: string }>(
      'SELECT project_id, status, number FROM purchase_orders WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const order = rows[0];
    if (!order) throw notFound('Purchase order not found');
    await assertProjectAccess(req, String(order.project_id));
    if (order.status !== 'approved') throw conflict('Approve the purchase order before issuing it');
    await db.query("UPDATE purchase_orders SET status = 'sent', updated_at = now() WHERE id = $1", [req.params.id]);
    await recordAudit({
      companyId: req.companyId,
      projectId: String(order.project_id),
      userId: req.user!.id,
      action: 'update',
      entityType: 'purchase_order',
      entityId: req.params.id,
      summary: `Issued purchase order ${order.number}`,
      ip: req.ip,
    });
    res.json({ sent: true });
  }),
);

router.post(
  '/requisitions/from-boq',
  requirePermission('procurement.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        boqId: z.string().uuid(),
        itemIds: z.array(z.string().uuid()).max(200).optional(),
        requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        justification: z.string().trim().max(2000).optional().nullable(),
      })
      .parse(req.body);

    const boq = await db.query<{ id: string; project_id: string; number: string; title: string; status: string }>(
      'SELECT id, project_id, title, status FROM boqs WHERE id = $1 AND company_id = $2',
      [body.boqId, req.companyId],
    );
    const header = boq.rows[0];
    if (!header) throw notFound('BOQ not found');
    await assertProjectAccess(req, header.project_id);

    const params: unknown[] = [body.boqId, req.companyId];
    let itemFilter = '';
    if (body.itemIds?.length) {
      params.push(body.itemIds);
      itemFilter = ` AND id = ANY($3::uuid[])`;
    }
    const items = await db.query<{
      id: string;
      item_no: string | null;
      description: string;
      unit: string;
      quantity: string;
      rate: string;
    }>(
      `SELECT id, item_no, description, unit, quantity, rate FROM boq_items
        WHERE boq_id = $1 AND company_id = $2 AND is_group = false${itemFilter}
        ORDER BY sort_order, created_at`,
      params,
    );
    if (!items.rows.length) throw badRequest('The BOQ has no priced items to requisition');

    const result = await withTransaction(async (tx) => {
      const number = await nextDocumentNumber(tx, 'purchase_requisitions', req.companyId!, 'REQ');
      const id = uuid();
      await tx.query(
        `INSERT INTO purchase_requisitions (id, company_id, project_id, number, requested_by, required_date, justification, boq_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'submitted')`,
        [
          id,
          req.companyId,
          header.project_id,
          number,
          req.user!.id,
          body.requiredDate ?? null,
          body.justification ?? `Material requirement generated from BOQ ${header.title}.`,
          header.id,
        ],
      );
      for (const [index, item] of items.rows.entries()) {
        await tx.query(
          `INSERT INTO purchase_requisition_lines (id, company_id, requisition_id, item_id, description, unit, quantity,
                                                   estimated_rate, sort_order, boq_item_id)
           VALUES ($1,$2,$3,NULL,$4,$5,$6,$7,$8,$9)`,
          [
            uuid(),
            req.companyId,
            id,
            `${item.item_no ? `${item.item_no} ` : ''}${item.description}`.slice(0, 500),
            item.unit,
            item.quantity,
            item.rate,
            index,
            item.id,
          ],
        );
      }
      return { id, number, lineCount: items.rows.length };
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: header.project_id,
      userId: req.user!.id,
      action: 'create',
      entityType: 'purchase_requisition',
      entityId: result.id,
      summary: `Requisition ${result.number} raised from BOQ ${header.title}`,
      metadata: { boqId: header.id, lines: result.lineCount },
      ip: req.ip,
    });
    res.status(201).json({ requisitionId: result.id, number: result.number, lines: result.lineCount });
  }),
);

export default router;
