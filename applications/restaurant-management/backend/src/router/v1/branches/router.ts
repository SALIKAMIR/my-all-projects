import { Router } from 'express';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { getDb } from '@esenziat/db';
import { createBranch, listBranches } from '@esenziat/db';
import { createBranchSchema, updateBranchSchema } from '../../../validations/branches.js';
import { notFoundError } from '../../../error-handler.js';

export function branchesRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const rows = await listBranches(db, req.organizationId!);
      res.json({ items: rows });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const branch = await db
        .selectFrom('branches')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!branch || branch.organization_id !== req.organizationId) {
        throw notFoundError('Branch');
      }

      res.json({ item: branch });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = createBranchSchema.parse(req.body);
      const db = getDb();

      const branch = await createBranch(db, {
        organizationId: req.organizationId!,
        name: body.name,
        slug: body.slug,
        code: body.code,
        type: body.type,
        address: body.address,
        contact: body.contact,
        settings: {
          public_ordering_enabled: body.publicOrderingEnabled,
          minimum_order_value: body.minimumOrderValue,
          delivery_charge: body.deliveryCharge,
          delivery_zones: body.deliveryZones,
        },
      });

      res.status(201).json({ item: branch });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = updateBranchSchema.parse(req.body);
      const db = getDb();

      const existing = await db
        .selectFrom('branches')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing || existing.organization_id !== req.organizationId) {
        throw notFoundError('Branch');
      }

      const updated = await db
        .updateTable('branches')
        .set({
          ...(body.name !== undefined && { name: body.name }),
          ...(body.slug !== undefined && { slug: body.slug }),
          ...(body.code !== undefined && { code: body.code }),
          ...(body.type !== undefined && { type: body.type }),
          ...(body.address !== undefined && { address: body.address }),
          ...(body.contact !== undefined && { contact: body.contact }),
          ...(body.operatingHours !== undefined && { operating_hours: body.operatingHours }),
          ...(body.publicOrderingEnabled !== undefined && { settings: { ...existing.settings, public_ordering_enabled: body.publicOrderingEnabled } }),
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

  return router;
}
