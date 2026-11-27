import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError, forbiddenError, idempotencyError } from '../../../error-handler.js';

function numeric(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'string') {
    const cleaned = n.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}


export function inventoryRouter(): Router {
  const router = Router();

  // Ingredients
  router.get('/ingredients', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { search, category, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('ingredients.organization_id'), req.organizationId!),
        db.isNull(db.ref('ingredients.deleted_at')),
      ];

      if (search) {
        conditions.push(db.or([
          db.like(db.ref('ingredients.name'), `%${search}%`),
          db.like(db.ref('ingredients.sku'), `%${search}%`),
        ]));
      }
      if (category) conditions.push(db.eq(db.ref('ingredients.category'), String(category)));

      const countRow = await db
        .selectFrom('ingredients')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('ingredients')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('name', 'asc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/ingredients', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        slug: z.string().min(1).max(255).optional(),
        sku: z.string().max(120).optional(),
        category: z.string().optional(),
        unit: z.string().default('pcs'),
        purchase_unit: z.string().optional(),
        conversion_to_purchase_unit: z.number().min(0).default(1),
        cost_price: z.number().min(0).default(0),
        cost_currency: z.string().default('INR'),
        min_stock_level: z.number().min(0).default(0),
        reorder_quantity: z.number().min(0).default(0),
        allow_expiry_tracking: z.boolean().default(false),
        allow_batch_tracking: z.boolean().default(false),
        notes: z.string().optional(),
        image_url: z.string().url().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      await db.transaction().execute(async (trx) => {
        if (body.sku) {
          const existing = await trx
            .selectFrom('ingredients')
            .selectAll()
            .where('organization_id', '=', req.organizationId!)
            .where('sku', '=', body.sku)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (existing) {
            throw conflictError('An ingredient with this SKU already exists in this organization');
          }
        }

        await trx
          .insertInto('ingredients')
          .values({
            id,
            organization_id: req.organizationId!,
            name: body.name,
            slug: body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            sku: body.sku ?? null,
            category: body.category ?? null,
            unit: body.unit,
            purchase_unit: body.purchase_unit ?? null,
            conversion_to_purchase_unit: body.conversion_to_purchase_unit,
            cost_price: body.cost_price,
            cost_currency: body.cost_currency,
            min_stock_level: body.min_stock_level,
            reorder_quantity: body.reorder_quantity,
            allow_expiry_tracking: body.allow_expiry_tracking,
            allow_batch_tracking: body.allow_batch_tracking,
            notes: body.notes ?? null,
            image_url: body.image_url ?? null,
            status: 'active',
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        // Mirror the new ingredient into per-branch inventory items so it shows up
        // in the Items tab and can be stocked in immediately.
        const targetBranches: string[] = req.branchId
          ? [req.branchId]
          : (await trx
              .selectFrom('branches')
              .select('id')
              .where('organization_id', '=', req.organizationId!)
              .where('deleted_at', 'is', null)
              .execute()).map((b) => b.id);

        for (const branchId of targetBranches) {
          const existingItem = await trx
            .selectFrom('inventory_items')
            .selectAll()
            .where('organization_id', '=', req.organizationId!)
            .where('branch_id', '=', branchId)
            .where('ingredient_id', '=', id)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();
          if (existingItem) continue;

          await trx
            .insertInto('inventory_items')
            .values({
              id: uuidv4(),
              organization_id: req.organizationId!,
              branch_id: branchId,
              ingredient_id: id,
              name: body.name,
              sku: body.sku ?? null,
              unit: body.unit,
              purchase_unit: body.purchase_unit ?? null,
              conversion_to_purchase_unit: body.conversion_to_purchase_unit,
              current_stock: 0,
              reserved_stock: 0,
              available_stock: 0,
              min_stock_level: body.min_stock_level,
              reorder_quantity: body.reorder_quantity,
              cost_price: body.cost_price,
              cost_currency: body.cost_currency,
              allow_expiry_tracking: body.allow_expiry_tracking,
              allow_batch_tracking: body.allow_batch_tracking,
              notes: body.notes ?? null,
              status: 'active',
              created_at: now,
              updated_at: now,
              deleted_at: null,
            })
            .execute();
        }
      });

      const ingredient = await db
        .selectFrom('ingredients')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      const inventoryItem = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('ingredient_id', '=', id)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'asc')
        .executeTakeFirst();

      res.status(201).json({ item: inventoryItem ?? ingredient, ingredient });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ingredients/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const ingredient = await db
        .selectFrom('ingredients')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!ingredient) throw notFoundError('Ingredient');

      res.json({ item: ingredient });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/ingredients/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1).optional(),
        sku: z.string().max(120).nullable().optional(),
        category: z.string().nullable().optional(),
        unit: z.string().optional(),
        purchase_unit: z.string().nullable().optional(),
        conversion_to_purchase_unit: z.number().min(0).optional(),
        cost_price: z.number().min(0).optional(),
        cost_currency: z.string().optional(),
        min_stock_level: z.number().min(0).optional(),
        reorder_quantity: z.number().min(0).optional(),
        allow_expiry_tracking: z.boolean().optional(),
        allow_batch_tracking: z.boolean().optional(),
        notes: z.string().nullable().optional(),
        image_url: z.string().url().nullable().optional(),
        status: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const existing = await db
        .selectFrom('ingredients')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing) throw notFoundError('Ingredient');

      if (body.sku && body.sku !== existing.sku) {
        const conflict = await db
          .selectFrom('ingredients')
          .selectAll()
          .where('organization_id', '=', req.organizationId!)
          .where('sku', '=', body.sku)
          .where('id', '!=', req.params.id)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (conflict) throw conflictError('Another ingredient already uses this SKU');
      }

      const updated = await db
        .updateTable('ingredients')
        .set({
          ...(body.name !== undefined && { name: body.name }),
          ...(body.sku !== undefined && { sku: body.sku }),
          ...(body.category !== undefined && { category: body.category }),
          ...(body.unit !== undefined && { unit: body.unit }),
          ...(body.purchase_unit !== undefined && { purchase_unit: body.purchase_unit }),
          ...(body.conversion_to_purchase_unit !== undefined && { conversion_to_purchase_unit: body.conversion_to_purchase_unit }),
          ...(body.cost_price !== undefined && { cost_price: body.cost_price }),
          ...(body.cost_currency !== undefined && { cost_currency: body.cost_currency }),
          ...(body.min_stock_level !== undefined && { min_stock_level: body.min_stock_level }),
          ...(body.reorder_quantity !== undefined && { reorder_quantity: body.reorder_quantity }),
          ...(body.allow_expiry_tracking !== undefined && { allow_expiry_tracking: body.allow_expiry_tracking }),
          ...(body.allow_batch_tracking !== undefined && { allow_batch_tracking: body.allow_batch_tracking }),
          ...(body.notes !== undefined && { notes: body.notes }),
          ...(body.image_url !== undefined && { image_url: body.image_url }),
          ...(body.status !== undefined && { status: body.status }),
          updated_at: new Date(),
        })
        .where('id', '=', req.params.id)
        .returningAll()
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Inventory items (branch stock)
  router.get('/items', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id, low_stock, search, category, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('inventory_items.organization_id'), req.organizationId!),
        db.isNull(db.ref('inventory_items.deleted_at')),
        db.eq(db.ref('inventory_items.status'), 'active'),
      ];

      if (req.branchId && !branch_id) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), req.branchId));
      } else if (branch_id) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), String(branch_id)));
      }

      if (search) {
        conditions.push(db.or([
          db.like(db.ref('inventory_items.name'), `%${search}%`),
          db.like(db.ref('inventory_items.sku'), `%${search}%`),
        ]));
      }
      if (category) conditions.push(db.eq(db.ref('inventory_items.stock_category_id'), String(category)));
      if (low_stock === 'true') {
        conditions.push(db.lt(db.ref('inventory_items.available_stock'), db.ref('inventory_items.min_stock_level')));
      }

      const countRow = await db
        .selectFrom('inventory_items')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('name', 'asc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      const enriched = rows.map((item) => ({
        ...item,
        total_value: Number(item.current_stock) * Number(item.cost_price || 0),
      }));

      res.json({
        items: enriched,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/items/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');

      const batches = await db
        .selectFrom('inventory_batches')
        .selectAll()
        .where('inventory_item_id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('expiry_date', 'asc')
        .orderBy('created_at', 'asc')
        .execute();

      const recentTransactions = await db
        .selectFrom('stock_transactions')
        .selectAll()
        .where('inventory_item_id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .limit(20)
        .execute();

      res.json({
        item: { ...item, batches, recent_transactions: recentTransactions },
      });
    } catch (err) {
      next(err);
    }
  });

  // Stock transactions ledger
  router.get('/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { inventory_item_id, transaction_type, reference_type, reference_id, from, to, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('stock_transactions.organization_id'), req.organizationId!),
        db.isNull(db.ref('stock_transactions.deleted_at')),
      ];

      if (req.branchId) conditions.push(db.eq(db.ref('stock_transactions.branch_id'), req.branchId));
      if (inventory_item_id) conditions.push(db.eq(db.ref('stock_transactions.inventory_item_id'), String(inventory_item_id)));
      if (transaction_type) conditions.push(db.eq(db.ref('stock_transactions.transaction_type'), String(transaction_type)));
      if (reference_type) conditions.push(db.eq(db.ref('stock_transactions.reference_type'), String(reference_type)));
      if (reference_id) conditions.push(db.eq(db.ref('stock_transactions.reference_id'), String(reference_id)));

      if (from || to) {
        conditions.push(
          ...(from ? [db.gte(db.ref('stock_transactions.created_at'), new Date(String(from)))] : []),
          ...(to ? [db.lte(db.ref('stock_transactions.created_at'), new Date(String(to)))] : []),
        );
      }

      const countRow = await db
        .selectFrom('stock_transactions')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('stock_transactions')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  // Stock in
  router.post('/stock-in', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        inventory_item_id: z.string().uuid(),
        quantity: z.number().min(0.0001),
        unit: z.string().default('pcs'),
        cost_price: z.number().min(0).optional(),
        batch_number: z.string().optional(),
        expiry_date: z.string().nullable().optional(),
        supplier: z.string().optional(),
        purchase_order_id: z.string().uuid().optional(),
        reference_type: z.string().default('purchase'),
        notes: z.string().optional(),
        created_by: z.string().uuid().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      // Idempotency on reference
      if (body.purchase_order_id) {
        const existing = await db
          .selectFrom('stock_transactions')
          .selectAll()
          .where('organization_id', '=', req.organizationId!)
          .where('reference_type', '=', 'purchase_order')
          .where('reference_id', '=', body.purchase_order_id)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (existing) {
          throw idempotencyError('Stock in already recorded for this purchase order');
        }
      }

      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', body.inventory_item_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');
      if (item.branch_id !== body.branch_id) throw forbiddenError('Inventory item does not belong to this branch');

      const previousStock = Number(item.current_stock || 0);
      const quantity = numeric(body.quantity);
      const costPrice = body.cost_price != null ? numeric(body.cost_price) : Number(item.cost_price || 0);
      const newStock = previousStock + quantity;

      await db.transaction().execute(async (trx) => {
        // Update inventory item
        await trx
          .updateTable('inventory_items')
          .set({
            current_stock: newStock,
            available_stock: newStock,
            cost_price: costPrice,
            cost_currency: 'INR',
            updated_at: now,
          })
          .where('id', '=', body.inventory_item_id)
          .execute();

        // Create stock transaction
        await trx
          .insertInto('stock_transactions')
          .values({
            id,
            organization_id: req.organizationId!,
            branch_id: body.branch_id,
            inventory_item_id: body.inventory_item_id,
            transaction_type: 'stock_in',
            quantity,
            unit: body.unit,
            previous_stock: previousStock,
            new_stock: newStock,
            cost_price: costPrice,
            total_cost: quantity * costPrice,
            reference_type: body.reference_type,
            reference_id: body.purchase_order_id ?? null,
            batch_number: body.batch_number ?? null,
            expiry_date: body.expiry_date ? new Date(body.expiry_date) : null,
            notes: body.notes ?? null,
            created_by: body.created_by ?? req.userId ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        // Create/update batch if provided
        if (body.batch_number) {
          const batch = await trx
            .selectFrom('inventory_batches')
            .selectAll()
            .where('inventory_item_id', '=', body.inventory_item_id)
            .where('branch_id', '=', body.branch_id)
            .where('batch_number', '=', body.batch_number)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (batch) {
            await trx
              .updateTable('inventory_batches')
              .set({
                quantity: Number(batch.quantity || 0) + quantity,
                cost_price: costPrice,
                updated_at: now,
              })
              .where('id', '=', batch.id)
              .execute();
          } else {
            await trx
              .insertInto('inventory_batches')
              .values({
                id: uuidv4(),
                organization_id: req.organizationId!,
                branch_id: body.branch_id,
                inventory_item_id: body.inventory_item_id,
                batch_number: body.batch_number,
                quantity,
                unit: body.unit,
                expiry_date: body.expiry_date ? new Date(body.expiry_date) : null,
                cost_price: costPrice,
                supplier: body.supplier ?? null,
                status: 'active',
                created_at: now,
                updated_at: now,
                deleted_at: null,
              })
              .execute();
          }
        }
      });

      const created = await db
        .selectFrom('stock_transactions')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Stock out (deduction) - idempotent on reference
  router.post('/stock-out', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        inventory_item_id: z.string().uuid(),
        quantity: z.number().min(0.0001),
        unit: z.string().default('pcs'),
        reference_type: z.string().default('order'),
        reference_id: z.string().optional(),
        batch_id: z.string().uuid().nullable().optional(),
        notes: z.string().optional(),
        created_by: z.string().uuid().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      // Idempotency: prevent double deduction for the same order
      if (body.reference_id) {
        const existing = await db
          .selectFrom('stock_transactions')
          .selectAll()
          .where('organization_id', '=', req.organizationId!)
          .where('transaction_type', '=', 'stock_out')
          .where('reference_type', '=', body.reference_type)
          .where('reference_id', '=', body.reference_id)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (existing) {
          // Return the existing deduction rather than creating a duplicate
          return res.json({ item: existing, duplicate: true, message: 'Stock already deducted for this reference' });
        }
      }

      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', body.inventory_item_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');
      if (item.branch_id !== body.branch_id) throw forbiddenError('Inventory item does not belong to this branch');

      const availableStock = Number(item.available_stock || 0);
      const quantity = numeric(body.quantity);

      if (availableStock < quantity) {
        throw conflictError(`Insufficient stock. Available: ${availableStock}, requested: ${quantity}`);
      }

      const previousStock = availableStock;
      const newStock = previousStock - quantity;
      const costPrice = Number(item.cost_price || 0);

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('inventory_items')
          .set({
            current_stock: newStock,
            reserved_stock: 0,
            available_stock: newStock,
            updated_at: now,
          })
          .where('id', '=', body.inventory_item_id)
          .execute();

        await trx
          .insertInto('stock_transactions')
          .values({
            id,
            organization_id: req.organizationId!,
            branch_id: body.branch_id,
            inventory_item_id: body.inventory_item_id,
            transaction_type: 'stock_out',
            quantity,
            unit: body.unit,
            previous_stock: previousStock,
            new_stock: newStock,
            cost_price: costPrice,
            total_cost: quantity * costPrice,
            reference_type: body.reference_type,
            reference_id: body.reference_id ?? null,
            batch_id: body.batch_id ?? null,
            notes: body.notes ?? null,
            created_by: body.created_by ?? req.userId ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        // Adjust batch if provided
        if (body.batch_id) {
          const batch = await trx
            .selectFrom('inventory_batches')
            .selectAll()
            .where('id', '=', body.batch_id)
            .where('organization_id', '=', req.organizationId!)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (batch) {
            await trx
              .updateTable('inventory_batches')
              .set({
                quantity: Math.max(0, Number(batch.quantity || 0) - quantity),
                updated_at: now,
              })
              .where('id', '=', body.batch_id)
              .execute();
          }
        }
      });

      const created = await db
        .selectFrom('stock_transactions')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Stock adjustment
  router.post('/adjustments', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        inventory_item_id: z.string().uuid(),
        quantity: z.number(),
        unit: z.string().default('pcs'),
        reason: z.string().min(1),
        requires_approval: z.boolean().default(false),
        approval_workflow_id: z.string().uuid().nullable().optional(),
        notes: z.string().optional(),
        created_by: z.string().uuid().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', body.inventory_item_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');
      if (item.branch_id !== body.branch_id) throw forbiddenError('Inventory item does not belong to this branch');

      const previousStock = Number(item.current_stock || 0);
      const quantity = numeric(body.quantity);
      const newStock = Math.max(0, previousStock + quantity);
      const costPrice = Number(item.cost_price || 0);

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('inventory_items')
          .set({
            current_stock: newStock,
            available_stock: newStock,
            updated_at: now,
          })
          .where('id', '=', body.inventory_item_id)
          .execute();

        await trx
          .insertInto('stock_transactions')
          .values({
            id,
            organization_id: req.organizationId!,
            branch_id: body.branch_id,
            inventory_item_id: body.inventory_item_id,
            transaction_type: 'adjustment',
            quantity,
            unit: body.unit,
            previous_stock: previousStock,
            new_stock: newStock,
            cost_price: costPrice,
            total_cost: Math.abs(quantity * costPrice),
            reference_type: 'adjustment',
            reference_id: id,
            notes: body.notes ?? body.reason,
            created_by: body.created_by ?? req.userId ?? null,
            approval_workflow_id: body.approval_workflow_id ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();
      });

      const created = await db
        .selectFrom('stock_transactions')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Transfers
  router.get('/transfers', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, from_branch_id, to_branch_id, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('stock_transfers.organization_id'), req.organizationId!),
        db.isNull(db.ref('stock_transfers.deleted_at')),
      ];

      if (status) conditions.push(db.eq(db.ref('stock_transfers.status'), String(status)));
      if (from_branch_id) conditions.push(db.eq(db.ref('stock_transfers.from_branch_id'), String(from_branch_id)));
      if (to_branch_id) conditions.push(db.eq(db.ref('stock_transfers.to_branch_id'), String(to_branch_id)));

      const countRow = await db
        .selectFrom('stock_transfers')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('stock_transfers')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      const enriched = await Promise.all(
        rows.map(async (transfer) => {
          const items = await db
            .selectFrom('stock_transfer_items')
            .selectAll()
            .where('stock_transfer_id', '=', transfer.id)
            .where('deleted_at', 'is', null)
            .execute();
          return { ...transfer, items };
        }),
      );

      res.json({
        items: enriched,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/transfers', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        from_branch_id: z.string().uuid(),
        to_branch_id: z.string().uuid(),
        items: z.array(z.object({
          inventory_item_id: z.string().uuid(),
          quantity: z.number().min(0.0001),
          unit: z.string().default('pcs'),
          batch_id: z.string().uuid().nullable().optional(),
        })).min(1),
        notes: z.string().optional(),
        requested_by: z.string().uuid().optional(),
      }).parse(req.body);

      if (body.from_branch_id === body.to_branch_id) {
        throw conflictError('Source and destination branches must differ');
      }

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      // Verify items exist and belong to source branch
      for (const item of body.items) {
        const inv = await db
          .selectFrom('inventory_items')
          .selectAll()
          .where('id', '=', item.inventory_item_id)
          .where('organization_id', '=', req.organizationId!)
          .where('branch_id', '=', body.from_branch_id)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (!inv) throw notFoundError('Inventory item not found at source branch');
        if ((Number(inv.available_stock || 0)) < numeric(item.quantity)) {
          throw conflictError(`Insufficient stock for ${inv.name}`);
        }
      }

      await db.transaction().execute(async (trx) => {

        for (const item of body.items) {
          const quantity = numeric(item.quantity);

          await trx
            .insertInto('stock_transfer_items')
            .values({
              id: uuidv4(),
              stock_transfer_id: id,
              inventory_item_id: item.inventory_item_id,
              quantity,
              unit: item.unit,
              from_quantity: quantity,
              to_quantity: quantity,
              batch_id: item.batch_id ?? null,
              created_at: now,
              deleted_at: null,
            })
            .execute();

          // Deduct from source
          const sourceItem = await trx
            .selectFrom('inventory_items')
            .selectAll()
            .where('id', '=', item.inventory_item_id)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (!sourceItem) {
            throw notFoundError('Inventory item');
          }

          await trx
            .updateTable('inventory_items')
            .set({
              current_stock: Math.max(0, Number(sourceItem.current_stock || 0) - quantity),
              available_stock: Math.max(0, Number(sourceItem.available_stock || 0) - quantity),
              updated_at: now,
            })
            .where('id', '=', item.inventory_item_id)
            .execute();

          // Add to destination
          let destItem = await trx
            .selectFrom('inventory_items')
            .selectAll()
            .where('organization_id', '=', req.organizationId!)
            .where('branch_id', '=', body.to_branch_id)
            .where('ingredient_id', '=', sourceItem.ingredient_id)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (!destItem) {
            const destId = uuidv4();
            await trx
              .insertInto('inventory_items')
              .values({
                id: destId,
                organization_id: req.organizationId!,
                branch_id: body.to_branch_id,
                ingredient_id: sourceItem.ingredient_id,
                name: sourceItem.name,
                sku: sourceItem.sku,
                unit: sourceItem.unit,
                purchase_unit: sourceItem.purchase_unit,
                conversion_to_purchase_unit: sourceItem.conversion_to_purchase_unit,
                current_stock: quantity,
                reserved_stock: 0,
                available_stock: quantity,
                min_stock_level: sourceItem.min_stock_level,
                reorder_quantity: sourceItem.reorder_quantity,
                cost_price: sourceItem.cost_price,
                cost_currency: sourceItem.cost_currency,
                allow_expiry_tracking: sourceItem.allow_expiry_tracking,
                allow_batch_tracking: sourceItem.allow_batch_tracking,
                notes: sourceItem.notes,
                status: 'active',
                created_at: now,
                updated_at: now,
                deleted_at: null,
              })
              .execute();
          } else {
            await trx
              .updateTable('inventory_items')
              .set({
                current_stock: Number(destItem.current_stock || 0) + quantity,
                available_stock: Number(destItem.available_stock || 0) + quantity,
                updated_at: now,
              })
              .where('id', '=', destItem.id)
              .execute();
          }
        }

        await trx
          .updateTable('stock_transfers')
          .set({
            status: 'completed',
            completed_at: now,
            updated_at: now,
          })
          .where('id', '=', id)
          .execute();
      });

      const created = await db
        .selectFrom('stock_transfers')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      const items = await db
        .selectFrom('stock_transfer_items')
        .selectAll()
        .where('stock_transfer_id', '=', id)
        .where('deleted_at', 'is', null)
        .execute();

      res.status(201).json({ item: { ...created, items } });
    } catch (err) {
      next(err);
    }
  });

  // Wastage
  router.post('/wastage', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        inventory_item_id: z.string().uuid(),
        quantity: z.number().min(0.0001),
        unit: z.string().default('pcs'),
        wastage_type: z.enum(['wastage', 'spoilage', 'damage']).default('wastage'),
        batch_id: z.string().uuid().nullable().optional(),
        reason: z.string().optional(),
        notes: z.string().optional(),
        requires_approval: z.boolean().default(false),
        approval_workflow_id: z.string().uuid().nullable().optional(),
        recorded_by: z.string().uuid().optional(),
        approved_by: z.string().uuid().nullable().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', body.inventory_item_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');
      if (item.branch_id !== body.branch_id) throw forbiddenError('Inventory item does not belong to this branch');

      const quantity = numeric(body.quantity);

      if (Number(item.available_stock || 0) < quantity) {
        throw conflictError('Insufficient stock to record wastage');
      }

      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('inventory_items')
          .set({
            current_stock: Math.max(0, Number(item.current_stock || 0) - quantity),
            available_stock: Math.max(0, Number(item.available_stock || 0) - quantity),
            updated_at: now,
          })
          .where('id', '=', body.inventory_item_id)
          .execute();

        await trx
          .insertInto('stock_wastage')
          .values({
            id,
            organization_id: req.organizationId!,
            branch_id: body.branch_id,
            inventory_item_id: body.inventory_item_id,
            batch_id: body.batch_id ?? null,
            quantity,
            unit: body.unit,
            wastage_type: body.wastage_type,
            reason: body.reason ?? null,
            notes: body.notes ?? null,
            recorded_by: body.recorded_by ?? req.userId ?? null,
            approved_by: body.approved_by ?? null,
            approved_at: body.approved_by ? now : null,
            requires_approval: body.requires_approval,
            approval_workflow_id: body.approval_workflow_id ?? null,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          })
          .execute();

        if (body.batch_id) {
          const batch = await trx
            .selectFrom('inventory_batches')
            .selectAll()
            .where('id', '=', body.batch_id)
            .where('deleted_at', 'is', null)
            .executeTakeFirst();

          if (batch) {
            await trx
              .updateTable('inventory_batches')
              .set({
                quantity: Math.max(0, Number(batch.quantity || 0) - quantity),
                updated_at: now,
              })
              .where('id', '=', body.batch_id)
              .execute();
          }
        }
      });

      const created = await db
        .selectFrom('stock_wastage')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Stock counts
  router.get('/counts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, inventory_item_id, count_date, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('stock_counts.organization_id'), req.organizationId!),
        db.isNull(db.ref('stock_counts.deleted_at')),
      ];

      if (status) conditions.push(db.eq(db.ref('stock_counts.status'), String(status)));
      if (inventory_item_id) conditions.push(db.eq(db.ref('stock_counts.inventory_item_id'), String(inventory_item_id)));
      if (count_date) conditions.push(db.eq(db.ref('stock_counts.count_date'), new Date(String(count_date))));

      const countRow = await db
        .selectFrom('stock_counts')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('stock_counts')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('count_date', 'desc')
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/counts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        inventory_item_id: z.string().uuid(),
        counted_quantity: z.number().min(0),
        notes: z.string().optional(),
        counted_by: z.string().uuid(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      const item = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where('id', '=', body.inventory_item_id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) throw notFoundError('Inventory item');
      if (item.branch_id !== body.branch_id) throw forbiddenError('Inventory item does not belong to this branch');

      const systemQuantity = Number(item.current_stock || 0);
      const countedQuantity = numeric(body.counted_quantity);
      const variance = countedQuantity - systemQuantity;
      const varianceValue = variance * Number(item.cost_price || 0);

      const created = await db
        .insertInto('stock_counts')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: body.branch_id,
          inventory_item_id: body.inventory_item_id,
          counted_by: body.counted_by,
          counted_quantity: countedQuantity,
          system_quantity: systemQuantity,
          variance,
          variance_value: varianceValue,
          notes: body.notes ?? null,
          status: 'pending',
          count_date: new Date(),
          created_by: body.counted_by,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Inventory valuation
  router.get('/valuation', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id } = req.query as Record<string, unknown>;

      const conditions = [
        db.eq(db.ref('inventory_items.organization_id'), req.organizationId!),
        db.isNull(db.ref('inventory_items.deleted_at')),
        db.eq(db.ref('inventory_items.status'), 'active'),
      ];

      if (branch_id) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), String(branch_id)));
      } else if (req.branchId) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), req.branchId));
      }

      const rows = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .execute();

      let totalValue = 0;
      let totalQty = 0;
      for (const item of rows) {
        const qty = Number(item.current_stock || 0);
        const price = Number(item.cost_price || 0);
        totalValue += qty * price;
        totalQty += qty;
      }

      res.json({
        items: rows.map((item) => ({
          ...item,
          total_value: Number(item.current_stock || 0) * Number(item.cost_price || 0),
        })),
        summary: {
          total_quantity: totalQty,
          total_value: totalValue,
          currency: 'INR',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Low stock / reorder alerts
  router.get('/alerts/low-stock', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id } = req.query as Record<string, unknown>;

      const conditions = [
        db.eq(db.ref('inventory_items.organization_id'), req.organizationId!),
        db.isNull(db.ref('inventory_items.deleted_at')),
        db.eq(db.ref('inventory_items.status'), 'active'),
        db.lt(db.ref('inventory_items.available_stock'), db.ref('inventory_items.min_stock_level')),
      ];

      if (branch_id) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), String(branch_id)));
      } else if (req.branchId) {
        conditions.push(db.eq(db.ref('inventory_items.branch_id'), req.branchId));
      }

      const items = await db
        .selectFrom('inventory_items')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('min_stock_level', 'asc')
        .execute();

      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  // Expiring stock alerts
  router.get('/alerts/expiring', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id, days = '7' } = req.query as Record<string, unknown>;

      const daysNum = Math.max(1, parseInt(String(days), 10) || 7);
      const threshold = new Date();
      threshold.setDate(threshold.getDate() + daysNum);

      const conditions = [
        db.eq(db.ref('inventory_batches.organization_id'), req.organizationId!),
        db.isNull(db.ref('inventory_batches.deleted_at')),
        db.eq(db.ref('inventory_batches.status'), 'active'),
        db.isNotNull(db.ref('inventory_batches.expiry_date')),
        db.lte(db.ref('inventory_batches.expiry_date'), threshold),
      ];

      if (branch_id) {
        conditions.push(db.eq(db.ref('inventory_batches.branch_id'), String(branch_id)));
      } else if (req.branchId) {
        conditions.push(db.eq(db.ref('inventory_batches.branch_id'), req.branchId));
      }

      const batches = await db
        .selectFrom('inventory_batches')
        .innerJoin('inventory_items', 'inventory_items.id', 'inventory_batches.inventory_item_id')
        .select([
          db.ref('inventory_batches.id').as('batch_id'),
          db.ref('inventory_batches.batch_number').as('batch_number'),
          db.ref('inventory_batches.expiry_date').as('expiry_date'),
          db.ref('inventory_batches.quantity').as('batch_quantity'),
          db.ref('inventory_batches.unit').as('unit'),
          db.ref('inventory_batches.cost_price').as('cost_price'),
          db.ref('inventory_items.id').as('inventory_item_id'),
          db.ref('inventory_items.name').as('item_name'),
          db.ref('inventory_items.sku').as('sku'),
          db.ref('inventory_items.branch_id').as('branch_id'),
        ])
        .where((eb) => eb.and(conditions))
        .orderBy('inventory_batches.expiry_date', 'asc')
        .execute();

      res.json({ items: batches, threshold: threshold.toISOString() });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
