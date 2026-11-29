import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { migrate, get } from './db.js';
import { seedIfEmpty } from './seed.js';
import { normalizeStockAllocation } from './lib/stock.js';
import { productsRouter } from './routes/products.js';
import { movementsRouter } from './routes/movements.js';
import { suppliersRouter } from './routes/suppliers.js';
import { categoriesRouter } from './routes/categories.js';
import { purchasesRouter } from './routes/purchases.js';
import { salesRouter } from './routes/sales.js';
import { dashboardRouter } from './routes/dashboard.js';
import { reportsRouter } from './routes/reports.js';
import { activityRouter } from './routes/activity.js';
import { batchRouter } from './modules/batch/index.js';
import { warehouseRouter } from './modules/warehouse/index.js';
import { customerRouter } from './modules/customers/index.js';
import { returnRouter } from './modules/returns/index.js';
import { gstRouter } from './modules/gstcompliance/index.js';
import { expensesRouter } from './routes/expenses.js';
import { settingsRouter } from './routes/settings.js';
import { organizationRouter } from './routes/organization.js';
import { manufacturingRouter } from './routes/manufacturing.js';
import { automationRouter } from './routes/automation.js';
import { authRouter, ensureAdminAccount } from './routes/auth.js';
import { ecosystemRouter } from './routes/ecosystem.js';
import { enterpriseEcosystemRouter } from './routes/ecosystem-enterprise.js';
import { cleanupExpiredSessions, requireInventoryAccess, requireSession } from './middleware/auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
// fixed port so the Vite dev proxy always resolves; override with NEXUS_API_PORT
const PORT = Number(process.env.NEXUS_API_PORT) || 4000;

migrate();
seedIfEmpty();
normalizeStockAllocation();
ensureAdminAccount();
cleanupExpiredSessions();

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  let seeded = false;
  try { seeded = Boolean(get('SELECT 1 FROM products LIMIT 1')); } catch { seeded = false; }
  res.json({ status: 'online', service: 'essenziat-inventory-api', seeded, at: new Date().toISOString() });
});

// Authentication endpoints are public (login) or enforce their own session checks.
app.use('/api/auth', authRouter);

// Every remaining business route requires a verified session and Inventory entitlement.
app.use('/api', requireSession);
app.use('/api', requireInventoryAccess);
app.use('/api/products', productsRouter);
app.use('/api/movements', movementsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/sales', salesRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/activity', activityRouter);
app.use('/api/batches', batchRouter);
app.use('/api/warehouses', warehouseRouter);
app.use('/api/customers', customerRouter);
app.use('/api/returns', returnRouter);
app.use('/api/gst', gstRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/organization', organizationRouter);
app.use('/api/manufacturing', manufacturingRouter);
app.use('/api/automation', automationRouter);
app.use('/api/ecosystem', ecosystemRouter);
app.use('/api/enterprise', enterpriseEcosystemRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// production build hosting
const dist = path.join(root, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[api]', err);
  res.status(status).json({ error: err.message || 'Unexpected server error' });
});

app.listen(PORT, () => {
  console.log(`ESSENZIAT Retail & Inventory OS API running on http://localhost:${PORT}`);
  const activeCount = get("SELECT COUNT(*) AS c FROM products WHERE status = 'active'")?.c ?? 0;
  console.log(`Ready with ${activeCount} active catalog items.`);
});
