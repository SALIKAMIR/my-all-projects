import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { assertWarehouse, postStockMovement } from './service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/overview',
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (projectId) await assertProjectAccess(req, projectId);

    const items = await db.query(
      `SELECT mi.id, mi.code, mi.name, mi.category, mi.unit, mi.reorder_level, mi.unit_cost,
              COALESCE(SUM(sb.quantity), 0) AS total_quantity,
              COALESCE(SUM(sb.quantity * sb.avg_cost), 0) AS valuation,
              COUNT(sb.warehouse_id) AS warehouse_count
         FROM material_items mi
         LEFT JOIN stock_balances sb ON sb.item_id = mi.id AND sb.company_id = mi.company_id
        WHERE mi.company_id = $1 AND mi.is_active = true
        GROUP BY mi.id
        ORDER BY mi.name`,
      [req.companyId],
    );

    const rows: (Record<string, unknown> & { low_stock: boolean })[] = items.rows.map((row) => ({
      ...row,
      low_stock: Number(row.total_quantity) < Number(row.reorder_level) && Number(row.reorder_level) > 0,
    }));

    const warehouses = await db.query(
      `SELECT w.*, COALESCE(SUM(sb.quantity * sb.avg_cost), 0) AS valuation
         FROM warehouses w
         LEFT JOIN stock_balances sb ON sb.warehouse_id = w.id
        WHERE w.company_id = $1 GROUP BY w.id ORDER BY w.name`,
      [req.companyId],
    );

    const recent = await db.query(
      `SELECT st.*, mi.name AS item_name, mi.unit, w.name AS warehouse_name, u.full_name AS user_name
         FROM stock_transactions st
         JOIN material_items mi ON mi.id = st.item_id
         JOIN warehouses w ON w.id = st.warehouse_id
         LEFT JOIN users u ON u.id = st.created_by
        WHERE st.company_id = $1
        ORDER BY st.created_at DESC LIMIT 40`,
      [req.companyId],
    );

    res.json({
      items: rows,
      warehouses: warehouses.rows,
      recentTransactions: recent.rows,
      summary: {
        totalMaterials: rows.length,
        lowStock: rows.filter((row) => row.low_stock).length,
        totalValuation: rows.reduce((sum, row) => sum + Number(row.valuation), 0),
      },
    });
  }),
);

router.get(
  '/balances',
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : '';
    const params: unknown[] = [req.companyId];
    let clause = '';
    if (warehouseId) {
      params.push(warehouseId);
      clause = ' AND sb.warehouse_id = $2';
    }
    const { rows } = await db.query(
      `SELECT sb.*, mi.name AS item_name, mi.unit, mi.reorder_level, w.name AS warehouse_name
         FROM stock_balances sb
         JOIN material_items mi ON mi.id = sb.item_id
         JOIN warehouses w ON w.id = sb.warehouse_id
        WHERE sb.company_id = $1${clause}
        ORDER BY mi.name`,
      params,
    );
    res.json({ balances: rows });
  }),
);

router.post(
  '/receipts',
  requirePermission('inventory.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        purchaseOrderId: z.string().uuid(),
        warehouseId: z.string().uuid(),
        receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        notes: z.string().max(2000).optional().nullable(),
        lines: z
          .array(z.object({ poLineId: z.string().uuid(), quantity: z.coerce.number().positive() }))
          .min(1),
      })
      .parse(req.body);

    const result = await withTransaction(async (tx) => {
      const po = await tx.query<{ id: string; project_id: string; status: string; number: string }>(
        'SELECT id, project_id, status, number FROM purchase_orders WHERE id = $1 AND company_id = $2',
        [body.purchaseOrderId, req.companyId],
      );
      const order = po.rows[0];
      if (!order) throw notFound('Purchase order not found');
      if (!['approved', 'sent', 'partially_received'].includes(order.status)) {
        throw conflict('Only approved or sent purchase orders can be received');
      }
      await assertWarehouse(req.companyId!, body.warehouseId, tx);

      const count = await tx.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM goods_receipts WHERE company_id = $1',
        [req.companyId],
      );
      const number = `GRN-${new Date().getFullYear()}-${String(Number(count.rows[0]?.count ?? 0) + 1).padStart(4, '0')}`;
      const receiptId = uuid();
      await tx.query(
        `INSERT INTO goods_receipts (id, company_id, project_id, purchase_order_id, warehouse_id, number,
                                     received_date, received_by, notes)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::date, CURRENT_DATE),$8,$9)`,
        [
          receiptId,
          req.companyId,
          order.project_id,
          body.purchaseOrderId,
          body.warehouseId,
          number,
          body.receivedDate ?? null,
          req.user!.id,
          body.notes ?? null,
        ],
      );

      for (const line of body.lines) {
        const poLine = await tx.query<{
          id: string;
          item_id: string;
          quantity: string;
          quantity_received: string;
          rate: string;
        }>('SELECT id, item_id, quantity, quantity_received, rate FROM purchase_order_lines WHERE id = $1 AND purchase_order_id = $2', [
          line.poLineId,
          body.purchaseOrderId,
        ]);
        const row = poLine.rows[0];
        if (!row) throw badRequest('A receipt line does not belong to this purchase order');
        const remaining = Number(row.quantity) - Number(row.quantity_received);
        if (line.quantity > remaining + 0.0001) {
          throw conflict(`Cannot receive ${line.quantity}; only ${remaining} remains outstanding on this line`);
        }

        await tx.query(
          `INSERT INTO goods_receipt_lines (id, company_id, goods_receipt_id, purchase_order_line_id, item_id, quantity, unit_cost)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [uuid(), req.companyId, receiptId, row.id, row.item_id, line.quantity, Number(row.rate)],
        );
        await tx.query(
          'UPDATE purchase_order_lines SET quantity_received = quantity_received + $1 WHERE id = $2',
          [line.quantity, row.id],
        );
        await postStockMovement(tx, {
          companyId: req.companyId!,
          projectId: order.project_id,
          warehouseId: body.warehouseId,
          itemId: row.item_id,
          type: 'receipt',
          quantity: line.quantity,
          unitCost: Number(row.rate),
          referenceType: 'goods_receipt',
          referenceId: receiptId,
          note: `Received against ${order.number}`,
          userId: req.user!.id,
        });
      }

      const outstanding = await tx.query<{ remaining: string }>(
        `SELECT COALESCE(SUM(quantity - quantity_received), 0)::text AS remaining
           FROM purchase_order_lines WHERE purchase_order_id = $1`,
        [body.purchaseOrderId],
      );
      const remaining = Number(outstanding.rows[0]?.remaining ?? 0);
      await tx.query('UPDATE purchase_orders SET status = $1, updated_at = now() WHERE id = $2', [
        remaining <= 0.0001 ? 'received' : 'partially_received',
        body.purchaseOrderId,
      ]);

      return { receiptId, number, remaining };
    });

    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'goods_receipt',
      entityId: result.receiptId,
      summary: `Posted goods receipt ${result.number}`,
      metadata: { purchaseOrderId: body.purchaseOrderId, lines: body.lines.length },
      ip: req.ip,
    });

    res.status(201).json(result);
  }),
);

router.post(
  '/consumption',
  requirePermission('inventory.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        warehouseId: z.string().uuid(),
        itemId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        consumedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        costCodeId: z.string().uuid().optional().nullable(),
        note: z.string().max(1000).optional().nullable(),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);

    const result = await withTransaction(async (tx) => {
      await assertWarehouse(req.companyId!, body.warehouseId, tx);
      const movement = await postStockMovement(tx, {
        companyId: req.companyId!,
        projectId: body.projectId,
        warehouseId: body.warehouseId,
        itemId: body.itemId,
        type: 'consumption',
        quantity: -Math.abs(body.quantity),
        referenceType: 'material_consumption',
        note: body.note ?? null,
        userId: req.user!.id,
      });
      const id = uuid();
      await tx.query(
        `INSERT INTO material_consumption (id, company_id, project_id, warehouse_id, item_id, quantity,
                                           consumed_on, cost_code_id, stock_transaction_id, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::date, CURRENT_DATE),$8,$9,$10,$11)`,
        [
          id,
          req.companyId,
          body.projectId,
          body.warehouseId,
          body.itemId,
          body.quantity,
          body.consumedOn ?? null,
          body.costCodeId ?? null,
          movement.transactionId,
          body.note ?? null,
          req.user!.id,
        ],
      );
      return { consumptionId: id, balance: movement.balance };
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'material_consumption',
      entityId: result.consumptionId,
      summary: 'Recorded material consumption',
      metadata: { itemId: body.itemId, quantity: body.quantity },
      ip: req.ip,
    });

    res.status(201).json(result);
  }),
);

router.post(
  '/adjustments',
  requirePermission('inventory.approve'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        warehouseId: z.string().uuid(),
        itemId: z.string().uuid(),
        quantity: z.coerce.number().refine((value) => value !== 0, 'Quantity must not be zero'),
        reason: z.string().trim().min(5, 'A reason is required for every stock adjustment').max(500),
      })
      .parse(req.body);

    const result = await withTransaction(async (tx) => {
      await assertWarehouse(req.companyId!, body.warehouseId, tx);
      const movement = await postStockMovement(tx, {
        companyId: req.companyId!,
        warehouseId: body.warehouseId,
        itemId: body.itemId,
        type: 'adjustment',
        quantity: body.quantity,
        referenceType: 'adjustment',
        reason: body.reason,
        userId: req.user!.id,
      });
      return movement;
    });

    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'adjustment',
      entityType: 'stock_transaction',
      entityId: result.transactionId,
      summary: `Stock adjustment: ${body.reason}`,
      metadata: { itemId: body.itemId, quantity: body.quantity },
      ip: req.ip,
    });

    res.status(201).json(result);
  }),
);

router.post(
  '/transfers',
  requirePermission('inventory.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fromWarehouseId: z.string().uuid(),
        toWarehouseId: z.string().uuid(),
        transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        note: z.string().max(1000).optional().nullable(),
        lines: z
          .array(z.object({ itemId: z.string().uuid(), quantity: z.coerce.number().positive() }))
          .min(1),
      })
      .parse(req.body);
    if (body.fromWarehouseId === body.toWarehouseId) {
      throw badRequest('Source and destination warehouses must be different');
    }

    const transferId = await withTransaction(async (tx) => {
      await assertWarehouse(req.companyId!, body.fromWarehouseId, tx);
      await assertWarehouse(req.companyId!, body.toWarehouseId, tx);
      const id = uuid();
      await tx.query(
        `INSERT INTO material_transfers (id, company_id, from_warehouse_id, to_warehouse_id, status,
                                         requested_by, approved_by, transfer_date, note)
         VALUES ($1,$2,$3,$4,'received',$5,$5,COALESCE($6::date, CURRENT_DATE),$7)`,
        [id, req.companyId, body.fromWarehouseId, body.toWarehouseId, req.user!.id, body.transferDate ?? null, body.note ?? null],
      );
      for (const line of body.lines) {
        await tx.query(
          'INSERT INTO material_transfer_lines (id, company_id, transfer_id, item_id, quantity) VALUES ($1,$2,$3,$4,$5)',
          [uuid(), req.companyId, id, line.itemId, line.quantity],
        );
        const out = await postStockMovement(tx, {
          companyId: req.companyId!,
          warehouseId: body.fromWarehouseId,
          itemId: line.itemId,
          type: 'transfer_out',
          quantity: -Math.abs(line.quantity),
          referenceType: 'material_transfer',
          referenceId: id,
          userId: req.user!.id,
        });
        await postStockMovement(tx, {
          companyId: req.companyId!,
          warehouseId: body.toWarehouseId,
          itemId: line.itemId,
          type: 'transfer_in',
          quantity: Math.abs(line.quantity),
          unitCost: out.avgCost,
          referenceType: 'material_transfer',
          referenceId: id,
          userId: req.user!.id,
        });
      }
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'transfer',
      entityType: 'material_transfer',
      entityId: transferId,
      summary: 'Posted warehouse transfer',
      metadata: { lines: body.lines.length },
      ip: req.ip,
    });

    res.status(201).json({ transferId });
  }),
);

export default router;
