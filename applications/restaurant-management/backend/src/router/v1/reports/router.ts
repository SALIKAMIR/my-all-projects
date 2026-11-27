import { Router } from 'express';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { getDb } from '@esenziat/db';

export function reportsRouter(): Router {
  const router = Router();

  router.get('/sales/summary', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, branch_id, type } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('orders.organization_id'), req.organizationId!), db.eq(db.ref('orders.status'), 'completed'), db.isNull(db.ref('orders.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('orders.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('orders.created_at'), new Date(String(to))));
      if (branch_id) conditions.push(db.eq(db.ref('orders.branch_id'), String(branch_id)));
      if (type) conditions.push(db.eq(db.ref('orders.type'), String(type)));
      const rows = await db.selectFrom('orders').select([db.func.sum(db.ref('orders.subtotal')).as('gross_sales'), db.func.sum(db.ref('orders.discount_amount')).as('total_discounts'), db.func.sum(db.ref('orders.tax_amount')).as('total_tax'), db.func.sum(db.ref('orders.total_amount')).as('net_sales')]).where((eb) => eb.and(conditions)).executeTakeFirst();
      res.json({
        period: { from: from ? String(from) : null, to: to ? String(to) : null },
        gross_sales: Number(rows?.gross_sales || 0),
        total_discounts: Number(rows?.total_discounts || 0),
        total_tax: Number(rows?.total_tax || 0),
        net_sales: Number(rows?.net_sales || 0),
        currency: 'INR',
      });
    } catch (err) { next(err); }
  });

  router.get('/sales/by-outlet', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, type } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('orders.organization_id'), req.organizationId!), db.eq(db.ref('orders.status'), 'completed'), db.isNull(db.ref('orders.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('orders.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('orders.created_at'), new Date(String(to))));
      if (type) conditions.push(db.eq(db.ref('orders.type'), String(type)));
      const rows = await db.selectFrom('orders').select([db.ref('orders.branch_id').as('branch_id'), db.func.sum(db.ref('orders.total_amount')).as('total_sales'), db.func.count(db.star()).as('order_count'), db.func.avg(db.ref('orders.total_amount')).as('avg_order_value')]).where((eb) => eb.and(conditions)).groupBy(db.ref('orders.branch_id')).execute();
      res.json({ items: rows, currency: 'INR' });
    } catch (err) { next(err); }
  });

  router.get('/sales/by-payment-method', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('payments.organization_id'), req.organizationId!), db.eq(db.ref('payments.status'), 'captured'), db.isNull(db.ref('payments.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('payments.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('payments.created_at'), new Date(String(to))));
      const rows = await db.selectFrom('payments').select([db.ref('payments.method').as('method'), db.func.sum(db.ref('payments.amount')).as('total'), db.func.count(db.star()).as('count')]).where((eb) => eb.and(conditions)).groupBy(db.ref('payments.method')).execute();
      res.json({ items: rows, currency: 'INR' });
    } catch (err) { next(err); }
  });

  router.get('/top-items', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, limit = '20' } = req.query as Record<string, unknown>;
      const limitNum = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 20));
      const conditions = [db.eq(db.ref('orders.organization_id'), req.organizationId!), db.eq(db.ref('orders.status'), 'completed'), db.isNull(db.ref('orders.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('orders.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('orders.created_at'), new Date(String(to))));
      const rows = await db.selectFrom('order_items').innerJoin('menu_items', 'menu_items.id', 'order_items.menu_item_id').select([db.ref('order_items.menu_item_id').as('menu_item_id'), db.ref('menu_items.name').as('name'), db.func.sum(db.ref('order_items.quantity')).as('quantity_sold'), db.func.sum(db.ref('order_items.price')).as('total_sales')]).where((eb) => eb.and(conditions)).groupBy(db.ref('order_items.menu_item_id')).groupBy(db.ref('menu_items.name')).orderBy(db.func.sum(db.ref('order_items.quantity')), 'desc').limit(limitNum).execute();
      res.json({ items: rows, currency: 'INR' });
    } catch (err) { next(err); }
  });

  router.get('/orders/analytics', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, branch_id, type } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('orders.organization_id'), req.organizationId!), db.isNull(db.ref('orders.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('orders.created_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('orders.created_at'), new Date(String(to))));
      if (branch_id) conditions.push(db.eq(db.ref('orders.branch_id'), String(branch_id)));
      if (type) conditions.push(db.eq(db.ref('orders.type'), String(type)));
      const [orders, avgAov, peakHour] = await Promise.all([
        db.selectFrom('orders').select(db.func.countAll().as('count')).where((eb) => eb.and(conditions)).executeTakeFirst(),
        db.selectFrom('orders').select(db.func.avg(db.ref('orders.total_amount')).as('avg')).where((eb) => eb.and(conditions)).executeTakeFirst(),
        db.selectFrom('orders').select([db.extract('hour', db.ref('orders.created_at')).as('hour'), db.func.count(db.star()).as('count')]).where((eb) => eb.and(conditions)).groupBy(db.extract('hour', db.ref('orders.created_at'))).orderBy(db.func.count(db.star()), 'desc').limit(1).executeTakeFirst(),
      ]);
      res.json({ total_orders: Number(orders?.count ?? 0), average_order_value: Number(avgAov?.avg ?? 0), peak_hour: Number(peakHour?.hour ?? null), peak_hour_order_count: Number(peakHour?.count ?? 0), currency: 'INR' });
    } catch (err) { next(err); }
  });

  router.get('/inventory/valuation', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('inventory_items.organization_id'), req.organizationId!), db.isNull(db.ref('inventory_items.deleted_at')), db.eq(db.ref('inventory_items.status'), 'active')];
      if (branch_id) conditions.push(db.eq(db.ref('inventory_items.branch_id'), String(branch_id)));
      else if (req.branchId) conditions.push(db.eq(db.ref('inventory_items.branch_id'), req.branchId));
      const rows = await db.selectFrom('inventory_items').selectAll().where((eb) => eb.and(conditions)).execute();
      let totalValue = 0;
      for (const item of rows) totalValue += Number(item.current_stock || 0) * Number(item.cost_price || 0);
      res.json({ items: rows.map(i => ({ ...i, total_value: Number(i.current_stock || 0) * Number(i.cost_price || 0) })), grand_total: totalValue, currency: 'INR' });
    } catch (err) { next(err); }
  });

  router.get('/expenses/trends', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('expenses.organization_id'), req.organizationId!), db.isNull(db.ref('expenses.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('expenses.date'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('expenses.date'), new Date(String(to))));
      const rows = await db.selectFrom('expenses').select([db.ref('expenses.date').as('date'), db.func.sum(db.ref('expenses.amount')).as('total')]).where((eb) => eb.and(conditions)).groupBy(db.extract('day', db.ref('expenses.date'))).groupBy(db.ref('expenses.date')).orderBy(db.ref('expenses.date'), 'asc').execute();
      res.json({ items: rows, currency: 'INR' });
    } catch (err) { next(err); }
  });

  return router;
}
