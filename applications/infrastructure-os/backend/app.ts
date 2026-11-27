import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { db, dbEngine } from './db/client.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { loadWorkspaceContext, originGuard } from './middleware/auth.js';
import sessionRoutes from './modules/session/routes.js';
import companyRoutes from './modules/companies/routes.js';
import resourceRoutes from './modules/resources/routes.js';
import projectRoutes from './modules/projects/routes.js';
import drawingRoutes from './modules/drawings/routes.js';
import documentRoutes from './modules/documents/routes.js';
import boqRoutes from './modules/boq/routes.js';
import inventoryRoutes from './modules/inventory/routes.js';
import procurementRoutes from './modules/procurement/routes.js';
import financeRoutes from './modules/finance/routes.js';
import siteRoutes from './modules/site/routes.js';
import qualityRoutes from './modules/quality/routes.js';
import approvalRoutes from './modules/approvals/routes.js';
import aiRoutes from './modules/ai/routes.js';
import analyticsRoutes from './modules/analytics/routes.js';
import searchRoutes from './modules/search/routes.js';
import notificationRoutes from './modules/notifications/routes.js';
import reportRoutes from './modules/reports/routes.js';
import integrationRoutes from './modules/integrations/routes.js';
import automationRoutes from './modules/automation/routes.js';
import workspaceRoutes from './modules/workspace/routes.js';
import engineeringRouter from './modules/engineering/routes.js';
import studioRouter from './modules/studio/routes.js';
import collaborationRoutes from './modules/collaboration/routes.js';
import exportRoutes from './modules/exports/routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '4mb' }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = [env.appOrigin, `http://localhost:${env.port}`, `http://127.0.0.1:${env.port}`];
        if (!env.isProduction) {
          allowed.push('http://localhost:5173', 'http://127.0.0.1:5173');
        }
        callback(null, allowed.includes(origin.replace(/\/$/, '')));
      },
      credentials: true,
    }),
  );

  app.use('/api', originGuard, loadWorkspaceContext);

  app.get('/api/health', async (_req, res) => {
    res.json({
      status: 'ok',
      time: new Date().toISOString(),
      database: dbEngine(),
      environment: env.nodeEnv,
      mode: 'local',
      authentication: 'disabled',
    });
  });

  app.get('/api/version', (_req, res) => {
    res.json({ product: 'ESSENZIAT Construction & Infrastructure OS', version: '0.1.0' });
  });

  app.get('/api/diagnostics', async (_req, res) => {
    const migrations = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM schema_migrations');
    res.json({
      database: { engine: dbEngine(), migrations: Number(migrations.rows[0]?.count ?? 0) },
      ai: { provider: env.ai.provider, configured: Boolean(env.ai.apiKey), baseUrlHost: safeHost(env.ai.baseUrl) },
      storage: { driver: env.storageDriver },
      email: { configured: Boolean(env.smtp.host) },
    });
  });

  app.use('/api/session', sessionRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/resources', resourceRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/drawings', drawingRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/boqs', boqRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/procurement', procurementRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/site', siteRoutes);
  app.use('/api/quality', qualityRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/integrations', integrationRoutes);
  app.use('/api/automation', automationRoutes);
  app.use('/api/workspace', workspaceRoutes);
  app.use('/api/engineering', engineeringRouter);
  app.use('/api/studio', studioRouter);
  app.use('/api/collaboration', collaborationRoutes);
  app.use('/api/exports', exportRoutes);

  app.use('/api', notFoundHandler);

  const distDir = path.resolve(process.cwd(), 'dist');
  if (env.isProduction && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'invalid-url';
  }
}
