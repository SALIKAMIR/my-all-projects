import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { badRequestError } from '../../error-handler.js';
import { resolveAuthorizedBranchId } from '../../auth/branch.js';

export const posOrderItemSchema = z.object({
  menu_item_id: z.string().min(1),
  quantity: z.number().int().positive(),
  variant_id: z.string().optional(),
  addons: z.array(z.record(z.unknown())).optional(),
  special_instructions: z.string().optional(),
  item_discount: z.number().nonnegative().optional(),
});

export const posCheckoutSchema = z.object({
  order_type: z.enum(['dine_in', 'takeaway', 'delivery']).default('dine_in'),
  table_id: z.string().optional(),
  customer_id: z.string().optional(),
  guest_name: z.string().optional(),
  guest_phone: z.string().optional(),
  order_discount_amount: z.number().nonnegative().default(0),
  discount_code: z.string().optional(),
  delivery_charge: z.number().nonnegative().default(0),
  service_charge_amount: z.number().nonnegative().default(0),
  items: z.array(posOrderItemSchema).min(1),
  notes: z.string().optional(),
  // Payment allocations
  payments: z.array(
    z.object({
      method: z.enum(['cash', 'upi', 'card', 'online', 'wallet']),
      amount: z.number().positive(),
      reference_id: z.string().optional(),
      idempotency_key: z.string().optional(),
    }),
  ).optional(),
});

export function posRouter(): Router {
  const router = Router();

  // POS Menu & Availability quick lookup (with categories, variants, and active stock)
  router.get('/menu', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      // Validates branch pinning/ownership; the catalog itself is organization-wide.
      await resolveAuthorizedBranchId(req, req.query.branch_id as string | undefined);

      const categories = await db
        .selectFrom('menu_categories')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('name', 'asc')
        .execute();

      const items = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('name', 'asc')
        .execute();

      const variants = await db
        .selectFrom('menu_variants')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .execute();

      const addons = await db
        .selectFrom('menu_addons')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .execute();

      res.json({
        success: true,
        data: {
          categories,
          items,
          variants,
          addons,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Calculate bill totals backend-authoritatively (never trusts client prices)
  router.post('/calculate', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = posCheckoutSchema.parse(req.body);

      let subtotal = 0;
      let totalItemDiscounts = 0;
      const verifiedItems = [];

      for (const item of body.items) {
        const menuItem = await db
          .selectFrom('menu_items')
          .selectAll()
          .where('id', '=', item.menu_item_id)
          .where('organization_id', '=', req.organizationId!)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (!menuItem) {
          throw badRequestError(`Menu item ${item.menu_item_id} not found`);
        }

        let unitPrice = Number(menuItem.base_price ?? (menuItem as any).price ?? 0);

        if (item.variant_id) {
          const variant = await db
            .selectFrom('menu_variants')
            .selectAll()
            .where('id', '=', item.variant_id)
            .where('menu_item_id', '=', menuItem.id)
            .executeTakeFirst();

          if (variant && variant.price !== null) {
            unitPrice = Number(variant.price);
          }
        }

        const lineBase = unitPrice * item.quantity;
        const lineDiscount = item.item_discount ? Math.min(lineBase, item.item_discount) : 0;
        const lineTotal = lineBase - lineDiscount;

        subtotal += lineBase;
        totalItemDiscounts += lineDiscount;

        verifiedItems.push({
          menu_item_id: menuItem.id,
          name: menuItem.name,
          quantity: item.quantity,
          unit_price: unitPrice,
          total_price: lineTotal,
          discount_amount: lineDiscount,
        });
      }

      // Check applicable tax rate
      const taxRow = await db
        .selectFrom('tax_rates')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('is_active', '=', true)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      const taxPercent = taxRow ? Number(taxRow.rate_percent) : 5; // default 5% restaurant GST if not set
      const netTaxable = Math.max(0, subtotal - totalItemDiscounts - body.order_discount_amount);
      const taxAmount = (netTaxable * taxPercent) / 100;
      const totalAmount = netTaxable + taxAmount + body.service_charge_amount + body.delivery_charge;

      res.json({
        success: true,
        data: {
          subtotal,
          item_discounts: totalItemDiscounts,
          order_discount: body.order_discount_amount,
          taxable_amount: netTaxable,
          tax_rate: taxPercent,
          tax_amount: Math.round(taxAmount * 100) / 100,
          service_charge: body.service_charge_amount,
          delivery_charge: body.delivery_charge,
          total_payable: Math.round(totalAmount * 100) / 100,
          verified_items: verifiedItems,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Complete POS Checkout Transaction (Creates Order, Items, Payments, KOT, and updates Table if Dine-In)
  router.post('/checkout', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = await resolveAuthorizedBranchId(req, req.query.branch_id as string | undefined);

      const body = posCheckoutSchema.parse(req.body);
      const orderId = uuidv4();

      // Recalculate everything authoritatively
      let subtotal = 0;
      let totalItemDiscounts = 0;
      const orderItemsToInsert: any[] = [];
      const kotItemsToInsert: any[] = [];

      for (const item of body.items) {
        const menuItem = await db
          .selectFrom('menu_items')
          .selectAll()
          .where('id', '=', item.menu_item_id)
          .where('organization_id', '=', req.organizationId!)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        if (!menuItem) {
          throw badRequestError(`Menu item ${item.menu_item_id} not found`);
        }

        let unitPrice = Number(menuItem.base_price ?? (menuItem as any).price ?? 0);

        if (item.variant_id) {
          const variant = await db
            .selectFrom('menu_variants')
            .selectAll()
            .where('id', '=', item.variant_id)
            .where('menu_item_id', '=', menuItem.id)
            .executeTakeFirst();

          if (variant && variant.price !== null) {
            unitPrice = Number(variant.price);
          }
        }

        const lineBase = unitPrice * item.quantity;
        const lineDiscount = item.item_discount ? Math.min(lineBase, item.item_discount) : 0;
        const lineTotal = lineBase - lineDiscount;

        subtotal += lineBase;
        totalItemDiscounts += lineDiscount;

        const orderItemId = uuidv4();
        orderItemsToInsert.push({
          id: orderItemId,
          order_id: orderId,
          menu_item_id: menuItem.id,
          quantity: item.quantity,
          unit_price: unitPrice,
          price: lineTotal,
          tax_amount: 0,
          discount_amount: lineDiscount,
          variant_id: item.variant_id ?? null,
          special_instructions: item.special_instructions ?? null,
          customizations: null,
          addons: item.addons ? JSON.stringify(item.addons) : null,
          status: 'pending',
          created_at: new Date(),
          updated_at: new Date(),
        });

        kotItemsToInsert.push({
          id: uuidv4(),
          menu_item_id: menuItem.id,
          variant_id: item.variant_id ?? null,
          quantity: item.quantity,
          unit_price: unitPrice,
          price: lineTotal,
          special_instructions: item.special_instructions ?? null,
          status: 'queued',
        });
      }

      // Taxes & Total
      const taxRow = await db
        .selectFrom('tax_rates')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('is_active', '=', true)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      const taxPercent = taxRow ? Number(taxRow.rate_percent) : 5;
      const netTaxable = Math.max(0, subtotal - totalItemDiscounts - body.order_discount_amount);
      const taxAmount = Math.round(((netTaxable * taxPercent) / 100) * 100) / 100;
      const totalPayable = Math.round((netTaxable + taxAmount + body.service_charge_amount + body.delivery_charge) * 100) / 100;

      // Validate payments if provided
      let totalPaid = 0;
      if (body.payments && body.payments.length > 0) {
        totalPaid = body.payments.reduce((acc, p) => acc + Number(p.amount), 0);
      }

      const paymentStatus = totalPaid >= totalPayable ? 'paid' : totalPaid > 0 ? 'partially_paid' : 'unpaid';
      const orderStatus = paymentStatus === 'paid' ? 'confirmed' : 'pending';

      const kotId = uuidv4();
      const kotNumber = `KOT-${Date.now().toString(36).toUpperCase()}`;

      // Find or assign kitchen station
      const station = await db
        .selectFrom('kitchen_stations')
        .select('id')
        .where('organization_id', '=', req.organizationId!)
        .where('is_active', '=', true)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      const stationId = station?.id ?? 'default-kitchen-station';

      await db.transaction().execute(async (trx) => {
        // 1. Create Order
        await trx
          .insertInto('orders')
          .values({
            id: orderId,
            organization_id: req.organizationId!,
            branch_id: branchId,
            customer_id: body.customer_id ?? null,
            table_id: body.table_id ?? null,
            type: body.order_type,
            source: 'pos',
            status: orderStatus,
            subtotal,
            tax_amount: taxAmount,
            tax_rate: taxPercent,
            discount_amount: totalItemDiscounts + body.order_discount_amount,
            service_charge_amount: body.service_charge_amount,
            delivery_charge: body.delivery_charge,
            total_amount: totalPayable,
            currency: 'INR',
            notes: body.notes ?? null,
            contact_name: body.guest_name ?? null,
            contact_phone: body.guest_phone ?? null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute();

        // 2. Insert Order Items
        for (const oi of orderItemsToInsert) {
          await trx.insertInto('order_items').values(oi).execute();
        }

        // 3. Process Payments
        if (body.payments && body.payments.length > 0) {
          for (const payment of body.payments) {
            await trx
              .insertInto('payments')
              .values({
                id: uuidv4(),
                order_id: orderId,
                organization_id: req.organizationId!,
                amount: payment.amount,
                currency: 'INR',
                method: payment.method,
                status: 'captured',
                reference_id: payment.reference_id ?? null,
                idempotency_key: payment.idempotency_key ?? null,
                captured_amount: payment.amount,
                captured_at: new Date(),
                created_at: new Date(),
                updated_at: new Date(),
              })
              .execute();
          }
        }

        // 4. Create KOT
        await trx
          .insertInto('kitchen_tickets')
          .values({
            id: kotId,
            order_id: orderId,
            organization_id: req.organizationId!,
            branch_id: branchId,
            station_id: stationId,
            status: 'queued',
            ticket_number: kotNumber,
            quantity: orderItemsToInsert.length,
            table_number: body.table_id ?? null,
            customer_name: body.guest_name ?? null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute();

        for (const ki of kotItemsToInsert) {
          await trx
            .insertInto('kitchen_ticket_items')
            .values({
              id: ki.id,
              kitchen_ticket_id: kotId,
              menu_item_id: ki.menu_item_id,
              variant_id: ki.variant_id,
              quantity: ki.quantity,
              unit_price: ki.unit_price,
              price: ki.price,
              status: ki.status,
              special_instructions: ki.special_instructions,
              created_at: new Date(),
              updated_at: new Date(),
            })
            .execute();
        }

        // 5. Update Table session if table_id is specified
        if (body.table_id) {
          await trx
            .updateTable('restaurant_tables')
            .set({
              status: 'occupied',
              current_order_id: orderId,
              updated_at: new Date(),
            })
            .where('id', '=', body.table_id)
            .execute();
        }
      });

      res.status(201).json({
        success: true,
        data: {
          order_id: orderId,
          kot_number: kotNumber,
          total_payable: totalPayable,
          total_paid: totalPaid,
          order_status: orderStatus,
          payment_status: paymentStatus,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
