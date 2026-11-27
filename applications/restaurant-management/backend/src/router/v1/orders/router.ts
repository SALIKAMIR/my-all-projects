import { Router } from 'express';
import { z } from 'zod';
import { sql } from 'kysely';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError, idempotencyError, forbiddenError } from '../../../error-handler.js';
import { ORDER_TYPE_DINE_IN, ORDER_STATUS_PENDING, ORDER_STATUS_CONFIRMED, ORDER_STATUS_PREPARING, ORDER_STATUS_READY, ORDER_STATUS_COMPLETED, ORDER_STATUS_CANCELLED, ORDER_STATUS_VOIDED, ORDER_STATUS_DELIVERED, ORDER_STATUS_REFUNDED, ORDER_STATUS_OUT_FOR_DELIVERY, ORDER_TYPE_PICKUP, PAYMENT_STATUS_PENDING, PAYMENT_STATUS_CAPTURED, PAYMENT_STATUS_FAILED, PAYMENT_METHOD_CASH, PAYMENT_METHOD_ONLINE, PAYMENT_METHOD_UPI, PAYMENT_METHOD_CARD, PAYMENT_METHOD_SPLIT } from '@esenziat/config';

function parseAmount(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'string') {
    const cleaned = n.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function ordersRouter(): Router {
  const router = Router();

  // List orders
  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, type, source, table_id, customer_id, search, from, to, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const conditions = [
        db.eq(db.ref('orders.organization_id'), req.organizationId!),
        db.isNull(db.ref('orders.deleted_at')),
      ];

      if (status) conditions.push(db.eq(db.ref('orders.status'), String(status)));
      if (type) conditions.push(db.eq(db.ref('orders.type'), String(type)));
      if (source) conditions.push(db.eq(db.ref('orders.source'), String(source)));
      if (table_id) conditions.push(db.eq(db.ref('orders.table_id'), String(table_id)));
      if (customer_id) conditions.push(db.eq(db.ref('orders.customer_id'), String(customer_id)));
      if (search) {
        conditions.push(db.or([
          db.like(db.ref('orders.notes'), `%${search}%`),
          db.like(db.ref('orders.customer_notes'), `%${search}%`),
          db.like(db.ref('orders.internal_notes'), `%${search}%`),
        ]));
      }

      let dateFilter;
      if (from || to) {
        dateFilter = db.and(
          ...(from ? [db.gte(db.ref('orders.created_at'), new Date(String(from)))] : []),
          ...(to ? [db.lte(db.ref('orders.created_at'), new Date(String(to)))] : []),
        );
        conditions.push(dateFilter);
      }

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const countRow = await db
        .selectFrom('orders')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('orders')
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

  // Create order
  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        type: z.enum([ORDER_TYPE_DINE_IN, 'takeaway', 'delivery', ORDER_TYPE_PICKUP, 'counter', 'online', 'phone', 'integration']),
        source: z.enum(['pos', 'qr', 'online', 'phone', 'integration', 'counter']).default('pos'),
        branch_id: z.string().uuid(),
        customer_id: z.string().uuid().nullable().optional(),
        table_id: z.string().uuid().nullable().optional(),
        reservation_id: z.string().uuid().nullable().optional(),
        employee_id: z.string().uuid().nullable().optional(),
        contact_name: z.string().optional(),
        contact_phone: z.string().optional(),
        delivery_address: z.record(z.string(), z.unknown()).nullable().optional(),
        delivery_time: z.string().nullable().optional(),
        scheduled_for: z.string().nullable().optional(),
        notes: z.string().optional(),
        customer_notes: z.string().optional(),
        internal_notes: z.string().optional(),
        special_instructions: z.string().optional(),
        no_of_guests: z.number().int().min(1).optional(),
        channel_order_id: z.string().optional(),
        items: z.array(z.object({
          menu_item_id: z.string().uuid(),
          quantity: z.number().int().min(1),
          unit_price: z.number().min(0),
          price: z.number().min(0),
          variant_id: z.string().uuid().nullable().optional(),
          notes: z.string().optional(),
          special_instructions: z.string().optional(),
          customizations: z.record(z.string(), z.unknown()).optional(),
          addons: z.array(z.object({
            id: z.string().uuid(),
            name: z.string(),
            price: z.number().min(0),
          })).optional(),
          station_ids: z.array(z.string().uuid()).optional(),
        })).min(1),
        coupon_code: z.string().optional(),
        tax_rate: z.number().min(0).max(100).optional(),
        service_charge_percent: z.number().min(0).max(100).optional(),
        discount_percent: z.number().min(0).max(100).optional(),
        discount_fixed: z.number().min(0).optional(),
        delivery_charge: z.number().min(0).optional(),
      }).parse(req.body);

      if (body.branch_id !== req.branchId && !req.branchId) {
        // allow org-level creation only if user has branch-less scope (rare)
        throw forbiddenError('Branch context required to create an order');
      }

      const db = getDb();
      const orderId = uuidv4();
      const now = new Date();

      // Compute totals from items. For dine-in + table, require table availability check later.
      let subtotal = 0;
      let itemTax = 0;
      let itemDiscount = 0;

      for (const item of body.items) {
        const itemPrice = parseAmount(item.price);
        const itemTaxLocal = itemPrice * item.quantity * ((parseAmount(body.tax_rate ?? 0)) / 100);
        const itemDiscountLocal = itemPrice * item.quantity * ((parseAmount(body.discount_percent ?? 0)) / 100);
        subtotal += itemPrice * item.quantity;
        itemTax += itemTaxLocal;
        itemDiscount += itemDiscountLocal;
      }

      const taxRate = parseAmount(body.tax_rate ?? 9);
      const taxAmount = subtotal * (taxRate / 100);
      const serviceChargePercent = parseAmount(body.service_charge_percent ?? 0);
      const serviceChargeAmount = subtotal * (serviceChargePercent / 100);
      const discountPercent = parseAmount(body.discount_percent ?? 0);
      const discountFixed = parseAmount(body.discount_fixed ?? 0);
      const discountAmount = Math.max(0, subtotal * (discountPercent / 100) + discountFixed);
      const deliveryCharge = parseAmount(body.delivery_charge ?? 0);

      const totalAmount = Math.max(0, subtotal + taxAmount + serviceChargeAmount + deliveryCharge - discountAmount);

      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('orders')
          .values({
            id: orderId,
            organization_id: req.organizationId!,
            branch_id: body.branch_id,
            customer_id: body.customer_id ?? null,
            table_id: body.table_id ?? null,
            reservation_id: body.reservation_id ?? null,
            employee_id: body.employee_id ?? null,
            type: body.type,
            source: body.source,
            status: ORDER_STATUS_PENDING,
            subtotal,
            tax_amount: taxAmount,
            discount_amount: discountAmount,
            service_charge_amount: serviceChargeAmount,
            delivery_charge: deliveryCharge,
            total_amount: totalAmount,
            currency: 'INR',
            tax_rate: taxRate,
            notes: body.notes ?? null,
            customer_notes: body.customer_notes ?? null,
            internal_notes: body.internal_notes ?? null,
            special_instructions: body.special_instructions ?? null,
            coupon_code: body.coupon_code ?? null,
            contact_phone: body.contact_phone ?? null,
            contact_name: body.contact_name ?? null,
            delivery_address: body.delivery_address ?? null,
            delivery_time: body.delivery_time ? new Date(body.delivery_time) : null,
            scheduled_for: body.scheduled_for ? new Date(body.scheduled_for) : null,
            created_at: now,
            updated_at: now,
            no_of_guests: body.no_of_guests ?? null,
            channel_order_id: body.channel_order_id ?? null,
          })
          .execute();

        for (const item of body.items) {
          const itemPrice = parseAmount(item.price);
          await trx
            .insertInto('order_items')
            .values({
              id: uuidv4(),
              order_id: orderId,
              menu_item_id: item.menu_item_id,
              quantity: item.quantity,
              unit_price: item.unit_price,
              price: itemPrice,
              tax_amount: itemPrice * item.quantity * (taxRate / 100),
              discount_amount: itemPrice * item.quantity * (discountPercent / 100),
              variant_id: item.variant_id ?? null,
              notes: item.notes ?? null,
              special_instructions: item.special_instructions ?? null,
              customizations: item.customizations ?? null,
              addons: item.addons ?? null,
              status: 'pending',
              station_ids: item.station_ids ?? null,
              created_at: now,
              updated_at: now,
            })
            .execute();
        }
      });

      const created = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', orderId)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Get order
  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order || order.organization_id !== req.organizationId) {
        throw notFoundError('Order');
      }

      if (order.branch_id !== req.branchId && req.branchId) {
        // cross-branch read is restricted unless user has org-wide scope
        throw forbiddenError('Cross-branch order access');
      }

      const items = await db
        .selectFrom('order_items')
        .selectAll()
        .where('order_id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'asc')
        .execute();

      const payments = await db
        .selectFrom('payments')
        .selectAll()
        .where('order_id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'asc')
        .execute();

      const statusHistory = await db
        .selectFrom('order_status_history')
        .selectAll()
        .where('order_id', '=', req.params.id)
        .orderBy('created_at', 'asc')
        .execute();

      res.json({
        item: { ...order, items, payments, status_history: statusHistory },
      });
    } catch (err) {
      next(err);
    }
  });

  // Update order status
  router.post('/:id/status', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        status: z.enum([ORDER_STATUS_CONFIRMED, ORDER_STATUS_PREPARING, ORDER_STATUS_READY, ORDER_STATUS_OUT_FOR_DELIVERY, ORDER_STATUS_DELIVERED, ORDER_STATUS_COMPLETED, ORDER_STATUS_CANCELLED, ORDER_STATUS_VOIDED, ORDER_STATUS_REFUNDED, ORDER_STATUS_PENDING]),
        reason: z.string().optional(),
        notes: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order || order.organization_id !== req.organizationId) {
        throw notFoundError('Order');
      }

      if (order.status === ORDER_STATUS_CANCELLED || order.status === ORDER_STATUS_VOIDED) {
        throw conflictError('Order is already cancelled/voided');
      }

      const now = new Date();
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('orders')
          .set({
            status: body.status,
            updated_at: now,
            ...(body.status === ORDER_STATUS_CANCELLED && {
              cancelled_at: now,
              cancelled_by: req.userId ?? null,
              cancellation_reason: body.reason ?? null,
            }),
            ...(body.status === ORDER_STATUS_COMPLETED && { completed_at: now }),
          })
          .where('id', '=', req.params.id)
          .execute();

        await trx
          .insertInto('order_status_history')
          .values({
            id: uuidv4(),
            order_id: req.params.id,
            from_status: order.status,
            to_status: body.status,
            changed_by: req.userId ?? null,
            reason: body.reason ?? null,
            metadata: { notes: body.notes },
            created_at: now,
          })
          .execute();
      });

      const updated = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Cancel order
  router.post('/:id/cancel', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        reason: z.string().optional(),
        restock_inventory: z.boolean().default(false),
      }).parse(req.body);

      const db = getDb();

      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order || order.organization_id !== req.organizationId) {
        throw notFoundError('Order');
      }

      if (order.status === ORDER_STATUS_CANCELLED) {
        throw conflictError('Order is already cancelled');
      }

      const now = new Date();
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('orders')
          .set({
            status: ORDER_STATUS_CANCELLED,
            updated_at: now,
            cancelled_at: now,
            cancelled_by: req.userId ?? null,
            cancellation_reason: body.reason ?? null,
          })
          .where('id', '=', req.params.id)
          .execute();

        await trx
          .insertInto('order_status_history')
          .values({
            id: uuidv4(),
            order_id: req.params.id,
            from_status: order.status,
            to_status: ORDER_STATUS_CANCELLED,
            changed_by: req.userId ?? null,
            reason: body.reason ?? null,
            metadata: {},
            created_at: now,
          })
          .execute();
      });

      const updated = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Mark ready (kitchen completion)
  router.post('/:id/ready', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        station_id: z.string().uuid().nullable().optional(),
      }).parse(req.body);

      const db = getDb();

      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order || order.organization_id !== req.organizationId) {
        throw notFoundError('Order');
      }

      if (order.status !== ORDER_STATUS_PREPARING && order.status !== ORDER_STATUS_CONFIRMED) {
        throw forbiddenError('Order must be preparing/confirmed before marking ready');
      }

      const now = new Date();
      await db
        .updateTable('orders')
        .set({
          status: ORDER_STATUS_READY,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .execute();

      await db
        .insertInto('order_status_history')
        .values({
          id: uuidv4(),
          order_id: req.params.id,
          from_status: order.status,
          to_status: ORDER_STATUS_READY,
          changed_by: req.userId ?? null,
          reason: body.station_id ? `Station ${body.station_id} ready` : null,
          metadata: { station_id: body.station_id },
          created_at: now,
        })
        .execute();

      const updated = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Payments
  router.post('/:id/payments', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        amount: z.number().min(0),
        method: z.enum([PAYMENT_METHOD_CASH, PAYMENT_METHOD_UPI, PAYMENT_METHOD_CARD, PAYMENT_METHOD_ONLINE, PAYMENT_METHOD_SPLIT]),
        provider: z.string().optional(),
        description: z.string().optional(),
        reference_id: z.string().optional(),
        idempotency_key: z.string().optional(),
        notes: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      // Idempotency
      if (body.idempotency_key) {
        const existing = await db
          .selectFrom('payments')
          .selectAll()
          .where('organization_id', '=', req.organizationId!)
          .where('idempotency_key', '=', body.idempotency_key)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (existing) {
          throw idempotencyError('A payment with this idempotency key already exists');
        }
      }

      const paymentId = uuidv4();
      const now = new Date();

      const payment = await db.transaction().execute(async (trx) => {
        const created = await trx
          .insertInto('payments')
          .values({
            id: paymentId,
            order_id: req.params.id,
            organization_id: req.organizationId!,
            amount: body.amount,
            currency: 'INR',
            method: body.method,
            status: PAYMENT_STATUS_PENDING,
            description: body.description ?? null,
            reference_id: body.reference_id ?? null,
            provider: body.provider ?? null,
            created_by: req.userId ?? null,
            idempotency_key: body.idempotency_key ?? null,
            created_at: now,
            updated_at: now,
          })
          .returningAll()
          .executeTakeFirst();

        await trx
          .insertInto('order_status_history')
          .values({
            id: uuidv4(),
            order_id: req.params.id,
            from_status: null,
            to_status: 'payment_added',
            changed_by: req.userId ?? null,
            metadata: { payment_id: paymentId, method: body.method, amount: body.amount },
            created_at: now,
          })
          .execute();

        return created;
      });

      res.status(201).json({ item: payment });
    } catch (err) {
      next(err);
    }
  });

  // Capture payment (for online payments)
  router.post('/payments/:paymentId/capture', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        amount: z.number().min(0).optional(),
      }).parse(req.body);

      const db = getDb();

      const payment = await db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', req.params.paymentId)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!payment) {
        throw notFoundError('Payment');
      }

      if (payment.status !== PAYMENT_STATUS_PENDING) {
        throw conflictError('Payment cannot be captured in current status');
      }

      const captureAmount = parseAmount(body.amount ?? payment.amount);
      const now = new Date();

      await db
        .updateTable('payments')
        .set({
          status: PAYMENT_STATUS_CAPTURED,
          captured_amount: captureAmount,
          captured_at: now,
          updated_at: now,
          processed_by: req.userId ?? null,
        })
        .where('id', '=', req.params.paymentId)
        .execute();

      const updated = await db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', req.params.paymentId)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Fail payment
  router.post('/payments/:paymentId/fail', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        error_code: z.string().optional(),
        error_message: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const payment = await db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', req.params.paymentId)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!payment) {
        throw notFoundError('Payment');
      }

      if (payment.status === PAYMENT_STATUS_FAILED) {
        throw conflictError('Payment already marked failed');
      }

      const now = new Date();
      await db
        .updateTable('payments')
        .set({
          status: PAYMENT_STATUS_FAILED,
          error_code: body.error_code ?? null,
          error_message: body.error_message ?? null,
          failed_at: now,
          updated_at: now,
          processed_by: req.userId ?? null,
        })
        .where('id', '=', req.params.paymentId)
        .execute();

      const updated = await db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', req.params.paymentId)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Refunds
  router.post('/:id/refunds', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        amount: z.number().min(0),
        reason: z.string().optional(),
        requires_approval: z.boolean().default(false),
        approval_workflow_id: z.string().uuid().nullable().optional(),
      }).parse(req.body);

      const db = getDb();

      const order = await db
        .selectFrom('orders')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!order || order.organization_id !== req.organizationId) {
        throw notFoundError('Order');
      }

      const refundId = uuidv4();
      const now = new Date();

      const refund = await db.transaction().execute(async (trx) => {
        const created = await trx
          .insertInto('refunds')
          .values({
            id: refundId,
            payment_id: undefined as unknown as string, // set by caller if known
            order_id: req.params.id,
            organization_id: req.organizationId!,
            amount: body.amount,
            currency: 'INR',
            reason: body.reason ?? null,
            status: 'pending',
            requires_approval: body.requires_approval,
            approval_workflow_id: body.approval_workflow_id ?? null,
            created_at: now,
            updated_at: now,
          })
          .returningAll()
          .executeTakeFirst();

        // If we know the payment, update its refunded_amount
        if (created?.payment_id) {
          await trx
            .updateTable('payments')
            .set({
              refunded_amount: sql`coalesce(${db.ref('payments.refunded_amount')}, 0) + ${body.amount}`,
              updated_at: now,
            })
            .where('id', '=', created.payment_id)
            .execute();
        }

        return created;
      });

      res.status(201).json({ item: refund });
    } catch (err) {
      next(err);
    }
  });

  // Cash shifts
  router.get('/cash-shifts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('cash_shifts.organization_id'), req.organizationId!),
        db.isNull(db.ref('cash_shifts.deleted_at')),
      ];
      if (status) conditions.push(db.eq(db.ref('cash_shifts.status'), String(status)));
      if (req.branchId) conditions.push(db.eq(db.ref('cash_shifts.branch_id'), req.branchId));

      const countRow = await db
        .selectFrom('cash_shifts')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('cash_shifts')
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

  router.post('/cash-shifts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        employee_id: z.string().uuid(),
        opening_amount: z.number().min(0).default(0),
        opening_notes: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      // Only one open shift per branch+employee at a time
      const openShift = await db
        .selectFrom('cash_shifts')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', body.branch_id)
        .where('employee_id', '=', body.employee_id)
        .where('status', '=', 'open')
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (openShift) {
        throw conflictError('An open cash shift already exists for this employee at this branch');
      }

      const id = uuidv4();
      const now = new Date();

      const created = await db
        .insertInto('cash_shifts')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: body.branch_id,
          employee_id: body.employee_id,
          status: 'open',
          opening_amount: body.opening_amount,
          opening_notes: body.opening_notes ?? null,
          created_at: now,
          updated_at: now,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  router.post('/cash-shifts/:id/close', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        closing_amount: z.number().min(0),
        expected_amount: z.number().min(0).optional(),
        variance_notes: z.string().optional(),
        notes: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      const shift = await db
        .selectFrom('cash_shifts')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!shift) {
        throw notFoundError('Cash shift');
      }

      if (shift.status !== 'open') {
        throw conflictError('Cash shift is not open');
      }

      const variance = body.closing_amount - (body.expected_amount ?? shift.opening_amount);
      const now = new Date();

      const updated = await db
        .updateTable('cash_shifts')
        .set({
          status: 'closed',
          closing_amount: body.closing_amount,
          expected_amount: body.expected_amount ?? shift.opening_amount,
          variance,
          variance_notes: body.variance_notes ?? null,
          notes: body.notes ?? null,
          closed_by: req.userId ?? null,
          closed_at: now,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .returningAll()
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Cash transactions
  router.post('/cash-shifts/:shiftId/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        type: z.enum(['cash_in', 'cash_out', 'payment_received', 'payment_dispensed', 'adjustment', 'drawer_open', 'drawer_close']),
        amount: z.number().min(0),
        description: z.string().optional(),
        reference_type: z.string().optional(),
        reference_id: z.string().nullable().optional(),
      }).parse(req.body);

      const db = getDb();

      const shift = await db
        .selectFrom('cash_shifts')
        .selectAll()
        .where('id', '=', req.params.shiftId)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!shift) {
        throw notFoundError('Cash shift');
      }

      const transactionId = uuidv4();
      const now = new Date();

      const created = await db
        .insertInto('cash_transactions')
        .values({
          id: transactionId,
          cash_shift_id: req.params.shiftId,
          organization_id: req.organizationId!,
          type: body.type,
          amount: body.amount,
          currency: 'INR',
          description: body.description ?? null,
          reference_type: body.reference_type ?? null,
          reference_id: body.reference_id ?? null,
          created_by: req.userId ?? null,
          created_at: now,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Reprints
  router.post('/reprints', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        document_type: z.enum(['receipt', 'invoice', 'kitchen_ticket', 'purchase_order', 'grn']),
        document_number: z.string().min(1),
        reference_id: z.string().nullable().optional(),
        printer_id: z.string().nullable().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      const now = new Date();

      await db
        .insertInto('document_reprints')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: req.branchId ?? null,
          document_type: body.document_type,
          document_number: body.document_number,
          reference_id: body.reference_id ?? null,
          printed_by: req.userId ?? null,
          printed_at: now,
          printer_id: body.printer_id ?? null,
        })
        .execute();

      const created = await db
        .selectFrom('document_reprints')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Reprint history
  router.get('/reprints', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { document_type, document_number, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('document_reprints.organization_id'), req.organizationId!),
      ];
      if (document_type) conditions.push(db.eq(db.ref('document_reprints.document_type'), String(document_type)));
      if (document_number) conditions.push(db.eq(db.ref('document_reprints.document_number'), String(document_number)));
      if (req.branchId) conditions.push(db.eq(db.ref('document_reprints.branch_id'), req.branchId));

      const countRow = await db
        .selectFrom('document_reprints')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('document_reprints')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('printed_at', 'desc')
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

  // Offline pending operations
  router.get('/offline-pending', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status = 'pending', pageSize = '100' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 100));

      const rows = await db
        .selectFrom('offline_pending_operations')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('status', '=', String(status))
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'asc')
        .limit(pageSizeNum)
        .execute();

      res.json({ items: rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/offline-pending', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        operation_type: z.string().min(1),
        payload: z.record(z.string(), z.unknown()),
        idempotency_key: z.string().optional(),
        device_id: z.string().optional(),
      }).parse(req.body);

      const db = getDb();

      if (body.idempotency_key) {
        const existing = await db
          .selectFrom('offline_pending_operations')
          .selectAll()
          .where('organization_id', '=', req.organizationId!)
          .where('idempotency_key', '=', body.idempotency_key)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (existing) {
          return res.json({ item: existing, duplicate: true });
        }
      }

      const id = uuidv4();
      const now = new Date();

      const created = await db
        .insertInto('offline_pending_operations')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: req.branchId ?? null,
          device_id: body.device_id ?? null,
          operation_type: body.operation_type,
          payload: body.payload,
          status: 'pending',
          idempotency_key: body.idempotency_key ?? null,
          attempt_count: 0,
          created_at: now,
        })
        .returningAll()
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  router.post('/offline-pending/:id/retry', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();

      const op = await db
        .selectFrom('offline_pending_operations')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!op) {
        throw notFoundError('Offline operation');
      }

      const now = new Date();
      await db
        .updateTable('offline_pending_operations')
        .set({
          status: 'pending',
          attempt_count: sql`${db.ref('offline_pending_operations.attempt_count')} + 1`,
          last_attempt_at: now,
        })
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('offline_pending_operations')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/offline-pending/:id/mark-processed', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        error: z.string().nullable().optional(),
      }).parse(req.body);

      const db = getDb();
      const now = new Date();

      const updated = await db
        .updateTable('offline_pending_operations')
        .set({
          status: body.error ? 'failed' : 'processed',
          error: body.error ?? null,
          processed_at: now,
          updated_at: now,
        })
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .returningAll()
        .executeTakeFirst();

      if (!updated) {
        throw notFoundError('Offline operation');
      }

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
