import { Router } from 'express';
import { getDb } from '@esenziat/db';

export function publicRouter(): Router {
  const router = Router();

  // Public menu for a branch's digital/QR menu
  router.get('/public/:branchId/menu', async (req, res, next) => {
    try {
      const db = getDb();
      const branchId = req.params.branchId;

      const branch = await db
        .selectFrom('branches')
        .selectAll()
        .where('id', '=', branchId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!branch) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Branch not found' } });
      }

      // Only expose public ordering if the organization opted in
      const org = await db
        .selectFrom('organizations')
        .select('public_ordering_enabled')
        .where('id', '=', branch.organization_id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!org?.public_ordering_enabled) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Public ordering is disabled for this outlet' } });
      }

      const categories = await db
        .selectFrom('menu_categories')
        .selectAll()
        .where('organization_id', '=', branch.organization_id)
        .where('branch_id', '=', branchId)
        .where('deleted_at', 'is', null)
        .where('status', '=', 'active')
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();

      const items = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('organization_id', '=', branch.organization_id)
        .where('status', '=', 'active')
        .where('deleted_at', 'is', null)
        .where((eb) => eb.or([
          eb(eb.ref('menu_items.branch_id'), '=', branchId),
          eb(eb.ref('menu_items.branch_id'), 'is', null),
        ]))
        .where((eb) => eb.or([
          eb(eb.ref('menu_items.available'), '=', true),
          eb(eb.ref('menu_items.available'), 'is', null),
        ]))
        .where((eb) => eb.not(eb(eb.ref('menu_items.sold_out'), '=', true)))
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();

      const addons = await db
        .selectFrom('menu_addons')
        .selectAll()
        .where('organization_id', '=', branch.organization_id)
        .where('deleted_at', 'is', null)
        .where('status', '=', 'active')
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();

      res.json({
        branch: {
          id: branch.id,
          name: branch.name,
          slug: branch.slug,
          address: branch.address,
          contact: branch.contact,
          operating_hours: branch.operating_hours,
          public_ordering_enabled: true,
        },
        categories,
        items,
        addons,
        public_ordering_enabled: true,
      });
    } catch (err) {
      next(err);
    }
  });

  // Fetch effective price for an item at a branch (used by cart)
  router.get('/public/:branchId/items/:itemId/price', async (req, res, next) => {
    try {
      const db = getDb();
      const { branchId, itemId } = req.params;

      const branch = await db
        .selectFrom('branches')
        .selectAll()
        .where('id', '=', branchId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!branch) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Branch not found' } });
      }

      const item = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', itemId)
        .where('status', '=', 'active')
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Item not found' } });
      }

      if (item.organization_id !== branch.organization_id) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Item not available at this outlet' } });
      }

      let effectivePrice = item.base_price;
      let effectiveCurrency = item.currency;

      if (item.branch_id !== branchId) {
        const override = await db
          .selectFrom('menu_item_branch_pricing')
          .selectAll()
          .where('menu_item_id', '=', itemId)
          .where('branch_id', '=', branchId)
          .executeTakeFirst();

        if (override) {
          effectivePrice = override.price;
          effectiveCurrency = override.currency;
        }
      }

      res.json({
        id: item.id,
        name: item.name,
        price: effectivePrice,
        currency: effectiveCurrency,
        available: item.available && !item.sold_out,
        sold_out: item.sold_out,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
