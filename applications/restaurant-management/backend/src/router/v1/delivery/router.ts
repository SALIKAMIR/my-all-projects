import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { getDb } from '@esenziat/db';

export function deliveryRouter(): Router {
  const router = Router();

  router.get('/delivery-zones', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const zones = await db.selectFrom('delivery_zones').selectAll().where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).orderBy('name', 'asc').execute();
      res.json({ items: zones });
    } catch (err) { next(err); }
  });

  router.post('/delivery-zones', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1), delivery_charge: z.number().min(0), minimum_order_value: z.number().min(0), serviceable_pincodes: z.array(z.string()).optional() }).parse(req.body);
      const db = getDb();
      const id = `dz_${Date.now().toString(36)}`;
      const now = new Date();
      await db.insertInto('delivery_zones').values({ id, organization_id: req.organizationId!, name: body.name, delivery_charge: body.delivery_charge, minimum_order_value: body.minimum_order_value, serviceable_pincodes: body.serviceable_pincodes ?? null, status: 'active', created_at: now, updated_at: now, deleted_at: null }).execute();
      const created = await db.selectFrom('delivery_zones').selectAll().where('id', '=', id).executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.get('/delivery-statuses', async (_req: AuthenticatedRequest, res, next) => {
    try {
      const statuses = ['pending', 'assigned', 'picked_up', 'out_for_delivery', 'delivered', 'failed', 'cancelled'];
      res.json({ items: statuses.map(s => ({ status: s })) });
    } catch (err) { next(err); }
  });

  return router;
}
