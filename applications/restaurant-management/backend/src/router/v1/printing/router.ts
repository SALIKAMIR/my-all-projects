import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { logger } from '../../../logger.js';

export function printingRouter(): Router {
  const router = Router();

  router.get('/printers', async (_req: AuthenticatedRequest, res, next) => {
    try {
      res.json({ message: 'Printer configuration endpoint. In local web mode, use browser print; desktop printing bridge is configured separately.', items: [] });
    } catch (err) { next(err); }
  });

  router.post('/printers', async (_req: AuthenticatedRequest, res, next) => {
    try {
      res.status(201).json({ message: 'Printer creation not implemented in local web mode; configure printers in desktop/Electron settings.' });
    } catch (err) { next(err); }
  });

  router.post('/print/receipt', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ document_type: z.enum(['receipt', 'invoice']), document_number: z.string(), data: z.record(z.string(), z.unknown()), printer_id: z.string().nullable().optional() }).parse(req.body);
      logger.info({ document_type: body.document_type, document_number: body.document_number }, 'print request received (browser print or desktop bridge)');
      res.json({ ok: true, mode: 'browser', print_url: `/print/${body.document_type}/${body.document_number}` });
    } catch (err) { next(err); }
  });

  return router;
}
