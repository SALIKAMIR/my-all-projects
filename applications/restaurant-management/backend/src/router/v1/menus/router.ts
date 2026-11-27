import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError } from '../../../error-handler.js';

export function menusRouter(): Router {
  const router = Router();

  // Menu categories
  router.get('/categories', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const items = await db
        .selectFrom('menu_categories')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('branch_id', '=', req.branchId ?? null)
        .where('deleted_at', 'is', null)
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/categories', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        icon: z.string().optional(),
        sort_order: z.number().int().default(0),
        branch_id: z.string().uuid().nullable().optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      await db
        .insertInto('menu_categories')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: body.branch_id ?? null,
          name: body.name,
          description: body.description ?? null,
          icon: body.icon ?? null,
          sort_order: body.sort_order,
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('menu_categories')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Menu items
  router.get('/items', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { category_id, available, search, branch_id } = req.query as Record<string, unknown>;

      const conditions = [
        db.and(
          db.eq(db.ref('menu_items.organization_id'), req.organizationId!),
          db.isNull(db.ref('menu_items.deleted_at')),
          db.eq(db.ref('menu_items.status'), 'active'),
        ),
      ];

      if (category_id) {
        conditions.push(db.eq(db.ref('menu_items.category_id'), category_id));
      }
      if (branch_id) {
        conditions.push(db.eq(db.ref('menu_items.branch_id'), branch_id));
      } else {
        conditions.push(db.or([db.isNull(db.ref('menu_items.branch_id')), db.eq(db.ref('menu_items.branch_id'), req.branchId)]));
      }
      if (available === 'true') {
        conditions.push(db.or([db.eq(db.ref('menu_items.available'), true), db.isNull(db.ref('menu_items.available'))]));
      }
      if (search) {
        conditions.push(db.or([
          db.like(db.ref('menu_items.name'), `%${search}%`),
          db.like(db.ref('menu_items.description'), `%${search}%`),
        ]));
      }

      const items = await db
        .selectFrom('menu_items')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('sort_order', 'asc')
        .orderBy('name', 'asc')
        .execute();

      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/items/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const item = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item || item.organization_id !== req.organizationId) {
        throw notFoundError('Menu item');
      }

      const variants = await db
        .selectFrom('menu_variants')
        .selectAll()
        .where('menu_item_id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .orderBy('name', 'asc')
        .execute();

      const addons = await db
        .selectFrom('menu_addons')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .orderBy('name', 'asc')
        .execute();

      res.json({
        item: { ...item, variants, available_addons: addons },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/items', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        category_id: z.string().uuid().optional(),
        base_price: z.number().min(0),
        currency: z.string().default('INR'),
        image_url: z.string().url().optional(),
        dietary_labels: z.array(z.string()).optional(),
        allergen_information: z.array(z.string()).optional(),
        preparation_time_minutes: z.number().int().min(0).optional(),
        available: z.boolean().default(true),
        sold_out: z.boolean().default(false),
        sort_order: z.number().int().default(0),
        branch_id: z.string().uuid().nullable().optional(),
        station_ids: z.array(z.string().uuid()).optional(),
        options: z.record(z.string(), z.unknown()).optional(),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      await db
        .insertInto('menu_items')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: body.branch_id ?? null,
          category_id: body.category_id ?? null,
          name: body.name,
          description: body.description ?? null,
          base_price: body.base_price,
          currency: body.currency,
          image_url: body.image_url ?? null,
          dietary_labels: body.dietary_labels ?? null,
          allergen_information: body.allergen_information ?? null,
          preparation_time_minutes: body.preparation_time_minutes ?? null,
          available: body.available,
          sold_out: body.sold_out,
          sort_order: body.sort_order,
          station_ids: body.station_ids ?? null,
          options: body.options ?? null,
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/items/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1).optional(),
        description: z.string().optional(),
        category_id: z.string().uuid().nullable().optional(),
        base_price: z.number().min(0).optional(),
        currency: z.string().optional(),
        image_url: z.string().url().nullable().optional(),
        dietary_labels: z.array(z.string()).optional(),
        allergen_information: z.array(z.string()).optional(),
        preparation_time_minutes: z.number().int().min(0).nullable().optional(),
        available: z.boolean().optional(),
        sold_out: z.boolean().optional(),
        sort_order: z.number().int().optional(),
        branch_id: z.string().uuid().nullable().optional(),
        station_ids: z.array(z.string().uuid()).optional(),
        options: z.record(z.string(), z.unknown()).optional(),
      }).parse(req.body);

      const db = getDb();

      const existing = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing || existing.organization_id !== req.organizationId) {
        throw notFoundError('Menu item');
      }

      const updated = await db
        .updateTable('menu_items')
        .set({
          ...(body.name !== undefined && { name: body.name }),
          ...(body.description !== undefined && { description: body.description }),
          ...(body.category_id !== undefined && { category_id: body.category_id }),
          ...(body.base_price !== undefined && { base_price: body.base_price }),
          ...(body.currency !== undefined && { currency: body.currency }),
          ...(body.image_url !== undefined && { image_url: body.image_url }),
          ...(body.dietary_labels !== undefined && { dietary_labels: body.dietary_labels }),
          ...(body.allergen_information !== undefined && { allergen_information: body.allergen_information }),
          ...(body.preparation_time_minutes !== undefined && { preparation_time_minutes: body.preparation_time_minutes }),
          ...(body.available !== undefined && { available: body.available }),
          ...(body.sold_out !== undefined && { sold_out: body.sold_out }),
          ...(body.sort_order !== undefined && { sort_order: body.sort_order }),
          ...(body.branch_id !== undefined && { branch_id: body.branch_id }),
          ...(body.station_ids !== undefined && { station_ids: body.station_ids }),
          ...(body.options !== undefined && { options: body.options }),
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

  // Outlet-specific pricing overrides
  router.post('/items/:id/pricing', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        branch_id: z.string().uuid(),
        price: z.number().min(0),
        currency: z.string().default('INR'),
      }).parse(req.body);

      const db = getDb();

      const existingItem = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existingItem || existingItem.organization_id !== req.organizationId) {
        throw notFoundError('Menu item');
      }

      // Idempotent upsert
      await db
        .insertInto('menu_item_branch_pricing')
        .values({
          id: uuidv4(),
          menu_item_id: req.params.id,
          branch_id: body.branch_id,
          price: body.price,
          currency: body.currency,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .onConflict((oc) => oc.column('menu_item_id').column('branch_id').doUpdateSet({
          price: body.price,
          currency: body.currency,
          updated_at: new Date(),
        }))
        .execute();

      const pricing = await db
        .selectFrom('menu_item_branch_pricing')
        .selectAll()
        .where('menu_item_id', '=', req.params.id)
        .where('branch_id', '=', body.branch_id)
        .executeTakeFirst();

      res.status(201).json({ item: pricing });
    } catch (err) {
      next(err);
    }
  });

  // Variants
  router.post('/items/:itemId/variants', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        price_adjustment: z.number().default(0),
        options: z.record(z.string(), z.array(z.string())).optional(),
      }).parse(req.body);

      const db = getDb();
      const variantId = uuidv4();

      await db
        .insertInto('menu_variants')
        .values({
          id: variantId,
          menu_item_id: req.params.itemId,
          organization_id: req.organizationId!,
          name: body.name,
          price_adjustment: body.price_adjustment,
          options: body.options ?? null,
          available: true,
          sort_order: 0,
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('menu_variants')
        .selectAll()
        .where('id', '=', variantId)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Addons
  router.post('/addons', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        price: z.number().min(0),
        currency: z.string().default('INR'),
        description: z.string().optional(),
        applies_to_categories: z.array(z.string().uuid()).optional(),
        applies_to_items: z.array(z.string().uuid()).optional(),
        multiple_allowed: z.boolean().default(true),
        max_quantity: z.number().int().min(1).default(1),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();
      await db
        .insertInto('menu_addons')
        .values({
          id,
          organization_id: req.organizationId!,
          name: body.name,
          price: body.price,
          currency: body.currency,
          description: body.description ?? null,
          applies_to_categories: body.applies_to_categories ?? null,
          applies_to_items: body.applies_to_items ?? null,
          multiple_allowed: body.multiple_allowed,
          max_quantity: body.max_quantity,
          available: true,
          sort_order: 0,
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('menu_addons')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Combos
  router.post('/combos', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        base_price: z.number().min(0),
        currency: z.string().default('INR'),
        items: z.array(z.object({
          menu_item_id: z.string().uuid(),
          quantity: z.number().int().min(0).default(1),
        })).min(1),
        discounts: z.array(z.object({
          coupon_code: z.string(),
          discount_percent: z.number().min(0).max(100),
        })).optional(),
        available: z.boolean().default(true),
      }).parse(req.body);

      const db = getDb();
      const id = uuidv4();

      await db
        .insertInto('menu_combos')
        .values({
          id,
          organization_id: req.organizationId!,
          name: body.name,
          description: body.description ?? null,
          base_price: body.base_price,
          currency: body.currency,
          items: body.items,
          discounts: body.discounts ?? null,
          available: body.available,
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('menu_combos')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Utilities
  router.get('/items/:id/price', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { branch_id } = req.query as Record<string, unknown>;

      const branchFilter = branch_id ? String(branch_id) : req.branchId;

      const item = await db
        .selectFrom('menu_items')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!item || item.organization_id !== req.organizationId) {
        throw notFoundError('Menu item');
      }

      let effectivePrice = item.base_price;
      let effectiveCurrency = item.currency;

      if (branchFilter && item.branch_id !== branchFilter) {
        const override = await db
          .selectFrom('menu_item_branch_pricing')
          .selectAll()
          .where('menu_item_id', '=', req.params.id)
          .where('branch_id', '=', branchFilter)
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
