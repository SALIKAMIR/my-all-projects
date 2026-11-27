import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../middlewares/auth-session.js';
import { notFoundError } from '../../error-handler.js';

export const createSupplierSchema = z.object({
  name: z.string().min(1),
  contact_person: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  tax_number: z.string().optional(),
  address: z.record(z.unknown()).optional(),
  payment_terms: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export function suppliersRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      let query = db
        .selectFrom('suppliers')
        .selectAll()
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null);

      if (req.query.status) {
        query = query.where('status', '=', String(req.query.status));
      }
      if (req.query.search) {
        query = query.where((eb) =>
          eb.or([
            eb('name', 'ilike', `%${req.query.search}%`),
            eb('contact_person', 'ilike', `%${req.query.search}%`),
            eb('email', 'ilike', `%${req.query.search}%`),
          ]),
        );
      }

      const suppliers = await query.orderBy('name', 'asc').execute();
      res.json({ success: true, data: suppliers });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const supplier = await db
        .selectFrom('suppliers')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!supplier) throw notFoundError('Supplier not found');

      // Recent purchase orders
      const purchaseOrders = await db
        .selectFrom('purchase_orders')
        .selectAll()
        .where('supplier_id', '=', supplier.id)
        .where('deleted_at', 'is', null)
        .orderBy('created_at', 'desc')
        .limit(10)
        .execute();

      res.json({ success: true, data: { ...supplier, recent_purchase_orders: purchaseOrders } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const body = createSupplierSchema.parse(req.body);
      const id = uuidv4();

      await db
        .insertInto('suppliers')
        .values({
          id,
          organization_id: req.organizationId!,
          name: body.name,
          contact_person: body.contact_person ?? null,
          email: body.email ?? null,
          phone: body.phone ?? null,
          tax_number: body.tax_number ?? null,
          address: body.address ? JSON.stringify(body.address) : null,
          payment_terms: body.payment_terms ?? null,
          notes: body.notes ?? null,
          status: body.status,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();

      const created = await db
        .selectFrom('suppliers')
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
      const body = updateSupplierSchema.parse(req.body);

      const existing = await db
        .selectFrom('suppliers')
        .selectAll()
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existing) throw notFoundError('Supplier not found');

      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (body.name !== undefined) updateData.name = body.name;
      if (body.contact_person !== undefined) updateData.contact_person = body.contact_person;
      if (body.email !== undefined) updateData.email = body.email;
      if (body.phone !== undefined) updateData.phone = body.phone;
      if (body.tax_number !== undefined) updateData.tax_number = body.tax_number;
      if (body.address !== undefined) updateData.address = JSON.stringify(body.address);
      if (body.payment_terms !== undefined) updateData.payment_terms = body.payment_terms;
      if (body.notes !== undefined) updateData.notes = body.notes;
      if (body.status !== undefined) updateData.status = body.status;

      await db
        .updateTable('suppliers')
        .set(updateData)
        .where('id', '=', req.params.id)
        .execute();

      const updated = await db
        .selectFrom('suppliers')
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
        .updateTable('suppliers')
        .set({ deleted_at: new Date(), updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      res.json({ success: true, message: 'Supplier deleted successfully' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
