import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { notFoundError, badRequestError } from '../../error-handler.js';

export const purchaseOrderItemSchema = z.object({
  ingredient_id: z.string().min(1),
  quantity_ordered: z.number().positive(),
  unit: z.string().min(1),
  unit_price: z.number().nonnegative(),
  notes: z.string().optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplier_id: z.string().min(1),
  po_number: z.string().optional(),
  expected_delivery_date: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(purchaseOrderItemSchema).min(1),
});

export const receivePurchaseOrderSchema = z.object({
  receipt_number: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      purchase_order_item_id: z.string().min(1),
      quantity_accepted: z.number().nonnegative(),
      quantity_rejected: z.number().nonnegative().default(0),
      rejection_reason: z.string().optional(),
      batch_number: z.string().optional(),
      expiry_date: z.string().optional(),
    }),
  ).min(1),
});

export function purchasingRouter(): Router {
  const router = Router();

  // List Purchase Orders
  router.get('/orders', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      let query = db
        .selectFrom('purchase_orders')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', branchId)
        .where('deleted_at', 'is', null);

      if (req.query.status) {
        query = query.where('status', '=', String(req.query.status));
      }
      if (req.query.supplier_id) {
        query = query.where('supplier_id', '=', String(req.query.supplier_id));
      }

      const orders = await query.orderBy('created_at', 'desc').execute();
      res.json({ success: true, data: orders });
    } catch (err) {
      next(err);
    }
  });

  // Get PO details with items and receipts
  router.get('/orders/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const po = await db
        .selectFrom('purchase_orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!po) throw notFoundError('Purchase order not found');

      const items = await db
        .selectFrom('purchase_order_items')
        .selectAll()
        .where('purchase_order_id', '=', po.id)
        .execute();

      const receipts = await db
        .selectFrom('purchase_receipts')
        .selectAll()
        .where('purchase_order_id', '=', po.id)
        .orderBy('created_at', 'desc')
        .execute();

      res.json({ success: true, data: { ...po, items, receipts } });
    } catch (err) {
      next(err);
    }
  });

  // Create Purchase Order (Draft / Ordered) - NOTE: Does NOT update stock until received!
  router.post('/orders', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      if (!branchId) throw badRequestError('branch_id is required');

      const body = createPurchaseOrderSchema.parse(req.body);
      const poId = uuidv4();
      const poNumber = body.po_number || `PO-${Date.now().toString(36).toUpperCase()}`;

      // Calculate totals
      let subtotal = 0;
      const calculatedItems = body.items.map((item) => {
        const itemTotal = Number(item.quantity_ordered) * Number(item.unit_price);
        subtotal += itemTotal;
        return {
          id: uuidv4(),
          purchase_order_id: poId,
          ingredient_id: item.ingredient_id,
          quantity_ordered: item.quantity_ordered,
          quantity_received: 0,
          unit: item.unit,
          unit_price: item.unit_price,
          total_price: itemTotal,
          notes: item.notes ?? null,
          created_at: new Date(),
          updated_at: new Date(),
        };
      });

      const totalAmount = subtotal; // can add tax calculation if needed

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('purchase_orders')
          .values({
            id: poId,
            organization_id: req.organizationId!,
            branch_id: branchId,
            supplier_id: body.supplier_id,
            po_number: poNumber,
            status: 'ordered',
            order_date: new Date(),
            expected_delivery_date: body.expected_delivery_date ? new Date(body.expected_delivery_date) : null,
            subtotal,
            tax_amount: 0,
            total_amount: totalAmount,
            notes: body.notes ?? null,
            created_by: req.userId ?? null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute();

        for (const item of calculatedItems) {
          await trx.insertInto('purchase_order_items').values(item).execute();
        }
      });

      const created = await db
        .selectFrom('purchase_orders')
        .selectAll()
        .where('id', '=', poId)
        .executeTakeFirst();

      res.status(201).json({ success: true, data: { ...created, items: calculatedItems } });
    } catch (err) {
      next(err);
    }
  });

  // Goods Receiving Workflow (Atomic Transaction: Updates PO, logs Receipt, Updates Inventory & Stock Ledger)
  router.post('/orders/:id/receive', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const po = await db
        .selectFrom('purchase_orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!po) throw notFoundError('Purchase order not found');
      if (po.status === 'received' || po.status === 'cancelled') {
        throw badRequestError(`Cannot receive goods for purchase order with status: ${po.status}`);
      }

      const body = receivePurchaseOrderSchema.parse(req.body);
      const receiptId = uuidv4();
      const receiptNumber = body.receipt_number || `GRN-${Date.now().toString(36).toUpperCase()}`;

      await db.transaction().execute(async (trx) => {
        // 1. Record Goods Receipt Header
        await trx
          .insertInto('purchase_receipts')
          .values({
            id: receiptId,
            purchase_order_id: po.id,
            organization_id: po.organization_id,
            branch_id: po.branch_id,
            receipt_number: receiptNumber,
            received_at: new Date(),
            received_by: req.userId ?? null,
            notes: body.notes ?? null,
            created_at: new Date(),
          })
          .execute();

        // 2. Process each received item
        let allFulfilled = true;

        for (const item of body.items) {
          const poItem = await trx
            .selectFrom('purchase_order_items')
            .selectAll()
            .where('id', '=', item.purchase_order_item_id)
            .where('purchase_order_id', '=', po.id)
            .executeTakeFirst();

          if (!poItem) continue;

          // Record receipt item
          await trx
            .insertInto('purchase_receipt_items')
            .values({
              id: uuidv4(),
              purchase_receipt_id: receiptId,
              purchase_order_item_id: poItem.id,
              ingredient_id: poItem.ingredient_id,
              quantity_accepted: item.quantity_accepted,
              quantity_rejected: item.quantity_rejected,
              unit: poItem.unit,
              rejection_reason: item.rejection_reason ?? null,
              batch_number: item.batch_number ?? null,
              expiry_date: item.expiry_date ? new Date(item.expiry_date) : null,
              created_at: new Date(),
            })
            .execute();

          const totalReceivedSoFar = Number(poItem.quantity_received) + Number(item.quantity_accepted);
          await trx
            .updateTable('purchase_order_items')
            .set({
              quantity_received: totalReceivedSoFar,
              updated_at: new Date(),
            })
            .where('id', '=', poItem.id)
            .execute();

          if (totalReceivedSoFar < Number(poItem.quantity_ordered)) {
            allFulfilled = false;
          }

          // 3. Atomically update inventory balance and stock ledger for accepted quantities
          if (item.quantity_accepted > 0) {
            // Check if inventory_items row exists for (branch_id, ingredient_id)
            let invItem = await trx
              .selectFrom('inventory_items')
              .selectAll()
              .where('branch_id', '=', po.branch_id)
              .where('ingredient_id', '=', poItem.ingredient_id)
              .where('deleted_at', 'is', null)
              .executeTakeFirst();

            const prevStock = invItem ? Number(invItem.current_stock || 0) : 0;
            const newStock = prevStock + Number(item.quantity_accepted);
            const costPrice = Number(poItem.unit_price);
            let invItemId = invItem?.id;

            if (invItem) {
              await trx
                .updateTable('inventory_items')
                .set({
                  current_stock: newStock,
                  available_stock: newStock - Number(invItem.reserved_stock || 0),
                  cost_price: costPrice,
                  updated_at: new Date(),
                })
                .where('id', '=', invItem.id)
                .execute();
            } else {
              invItemId = uuidv4();
              await trx
                .insertInto('inventory_items')
                .values({
                  id: invItemId,
                  organization_id: po.organization_id,
                  branch_id: po.branch_id,
                  ingredient_id: poItem.ingredient_id,
                  name: `Ingredient ${poItem.ingredient_id}`,
                  sku: `SKU-${Date.now().toString(36).toUpperCase()}`,
                  current_stock: newStock,
                  available_stock: newStock,
                  reserved_stock: 0,
                  unit: poItem.unit,
                  cost_price: costPrice,
                  min_stock_level: 0,
                  reorder_quantity: 0,
                  status: 'in_stock',
                  created_at: new Date(),
                  updated_at: new Date(),
                })
                .execute();
            }

            // Record in stock_transactions ledger
            await trx
              .insertInto('stock_transactions')
              .values({
                id: uuidv4(),
                organization_id: po.organization_id,
                branch_id: po.branch_id,
                inventory_item_id: invItemId!,
                transaction_type: 'purchase_receiving',
                quantity: item.quantity_accepted,
                unit: poItem.unit,
                previous_stock: prevStock,
                new_stock: newStock,
                cost_price: costPrice,
                total_cost: Number(item.quantity_accepted) * costPrice,
                reference_type: 'purchase_order',
                reference_id: po.id,
                batch_number: item.batch_number ?? null,
                expiry_date: item.expiry_date ? new Date(item.expiry_date) : null,
                notes: `Received via GRN ${receiptNumber}`,
                created_by: req.userId ?? null,
                created_at: new Date(),
                updated_at: new Date(),
              })
              .execute();
          }
        }

        // 4. Update PO Status
        const newStatus = allFulfilled ? 'received' : 'partially_received';
        await trx
          .updateTable('purchase_orders')
          .set({ status: newStatus, updated_at: new Date() })
          .where('id', '=', po.id)
          .execute();
      });

      res.json({
        success: true,
        message: 'Goods received successfully and inventory balances updated.',
        receipt_number: receiptNumber,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
