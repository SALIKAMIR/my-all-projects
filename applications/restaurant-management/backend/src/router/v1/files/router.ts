import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { getEnv } from '@esenziat/config';
import { logger } from '../../../logger.js';
import { writeFile, mkdir, access, constants } from 'fs/promises';
import { join } from 'path';

export function filesRouter(): Router {
  const router = Router();

  router.post('/upload', async (req: AuthenticatedRequest, res, next) => {
    try {
      const env = getEnv();
      if (env.ESENZIAT_STORAGE_PROVIDER !== 'local') {
        return res.status(501).json({ error: { code: 'NOT_IMPLEMENTED', message: 'Storage provider is not local; configure storage backend.' } });
      }
      const body = z.object({ path: z.string().min(1), filename: z.string().min(1), content_base64: z.string().min(1) }).parse(req.body);
      const storageDir = join(process.cwd(), env.ESENZIAT_STORAGE_LOCAL_DIR);
      await mkdir(join(storageDir, body.path), { recursive: true });
      const decoded = Buffer.from(body.content_base64, 'base64');
      if (decoded.length > 10 * 1024 * 1024) throw new Error('File too large');
      const filePath = join(storageDir, body.path, body.filename);
      await writeFile(filePath, decoded);
      const url = `/storage/${body.path}/${body.filename}`;
      logger.info({ path: body.path, filename: body.filename, size: decoded.length }, 'file uploaded');
      res.status(201).json({ url, filename: body.filename, size: decoded.length });
    } catch (err) { next(err); }
  });

  router.get('/storage/:path(.+)/:filename', async (req: AuthenticatedRequest, res, next) => {
    try {
      const env = getEnv();
      if (env.ESENZIAT_STORAGE_PROVIDER !== 'local') {
        return res.status(501).json({ error: { code: 'NOT_IMPLEMENTED', message: 'Storage provider is not local; configure storage backend.' } });
      }
      const storageDir = join(process.cwd(), env.ESENZIAT_STORAGE_LOCAL_DIR);
      const filePath = join(storageDir, req.params.path, req.params.filename);
      await access(filePath, constants.R_OK);
      res.sendFile(filePath);
    } catch (err) { next(err); }
  });

  return router;
}
