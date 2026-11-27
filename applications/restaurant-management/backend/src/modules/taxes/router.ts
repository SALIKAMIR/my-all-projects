import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { notFoundError } from '../../error-handler.js';

export const createTaxRateSchema = z.object({
  name: z.string().min(1),
  code: z.string().optional(),
  rate_percent: z.number().min(0).max(100),
  is_inclusive: z.boolean().default(false),
  is_active: z.boolean().default(true),
  components: z.record(z.unknown()).optional(), // e.g. { CGST: 2.5, SGST: 2.5 }
});

export const updateTaxRateSchema = createTaxRateSchema.partial();

export function taxesRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;

      let query = db
        .selectFrom('tax_rates')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null);

      if (branchId) {
        query = query.where((eb) =>
          eb.or([eb('branch_id', '=', branchId), eb('branch_id', 'is', null)]),
        );
      }

      const rates = await query.orderBy('name', 'asc').execute();
      res.json({ success: true, data: rates });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const branchId = (req.query.branch_id as string) || req.branchId;
      const body = createTaxRateSchema.parse(req.body);
      const id = uuidv4();

      await db
        .insertInto('tax_rates')
        .values({
          id,
          organization_id: req.organizationId!,
          branch_id: branchId ?? null,
          name: body.name,
          code: body.code ?? null,
          rate_percent: body.rate_percent,
          is_inclusive: body.is_inclusive,
          is_active: body.is_active,
          components: body.components ? JSON.stringify(body.components) : null,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();

      const created = await db
        .selectFrom('tax_rates')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = updateTaxRateSchema.parse(req.body);

      const existing = await db
        .selectFrom('tax_rates')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing) throw notFoundError('Tax rate not found');

      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (body.name !== undefined) updateData.name = body.name;
      if (body.code !== undefined) updateData.code = body.code;
      if (body.rate_percent !== undefined) updateData.rate_percent = body.rate_percent;
      if (body.is_inclusive !== undefined) updateData.is_inclusive = body.is_inclusive;
      if (body.is_active !== undefined) updateData.is_active = body.is_active;
      if (body.components !== undefined) updateData.components = JSON.stringify(body.components);

      await db
        .updateTable('tax_rates')
        .set(updateData)
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('tax_rates')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      await db
        .updateTable('tax_rates')
        .set({ deleted_at: new Date(), updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      res.json({ success: true, message: 'Tax rate deleted' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
