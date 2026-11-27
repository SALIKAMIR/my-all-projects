import { Router } from 'express';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { getDb } from '@esenziat/db';
import { createOrganization, listOrganizations } from '@esenziat/db';
import { createOrganizationSchema, updateOrganizationSchema } from '../../../validations/organizations.js';
import { notFoundError } from '../../../error-handler.js';

export function organizationsRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const rows = await listOrganizations(db, req.organizationId!);
      res.json({ items: rows });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const org = await db
        .selectFrom('organizations')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!org || org.tenant_id !== req.tenantId) {
        throw notFoundError('Organization');
      }

      res.json({ item: org });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = createOrganizationSchema.parse(req.body);
      const db = getDb();

      // Enforce tenant isolation on create
      const org = await createOrganization(db, {
        tenantId: req.tenantId!,
        name: body.name,
        slug: body.slug,
        profile: body.profile ?? undefined,
        taxSettings: body.taxSettings ?? undefined,
        fssaiDetails: body.fssaiDetails ?? undefined,
        publicOrderingEnabled: body.publicOrderingEnabled,
      });

      res.status(201).json({ item: org });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = updateOrganizationSchema.parse(req.body);
      const db = getDb();

      const existing = await db
        .selectFrom('organizations')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing || existing.tenant_id !== req.tenantId) {
        throw notFoundError('Organization');
      }

      const updated = await db
        .updateTable('organizations')
        .set({
          ...(body.name !== undefined && { name: body.name }),
          ...(body.slug !== undefined && { slug: body.slug }),
          ...(body.profile !== undefined && { profile: body.profile }),
          ...(body.taxSettings !== undefined && { tax_settings: body.taxSettings }),
          ...(body.fssaiDetails !== undefined && { fssai_details: body.fssaiDetails }),
          ...(body.publicOrderingEnabled !== undefined && { public_ordering_enabled: body.publicOrderingEnabled }),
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
