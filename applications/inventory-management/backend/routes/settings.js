import { Router } from 'express';
import { all, get, run } from '../db.js';
import { str } from '../utils.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAdmin } from '../middleware/auth.js';

export const settingsRouter = Router();

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', 'data');
const dbFile = path.join(dataDir, 'nexus.db');

settingsRouter.get('/', (_req, res) => {
  const rows = all('SELECT key, value FROM company_settings');
  const settings = {};
  for (const r of rows) {
    settings[r.key] = r.value;
  }
  res.json({ settings });
});

settingsRouter.put('/', requireAdmin, (req, res) => {
  const body = req.body ?? {};
  for (const [key, value] of Object.entries(body)) {
    run(
      `INSERT INTO company_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      str(key),
      str(value),
    );
  }
  const rows = all('SELECT key, value FROM company_settings');
  const settings = {};
  for (const r of rows) {
    settings[r.key] = r.value;
  }
  res.json({ settings, success: true });
});

// Database diagnostics and backup endpoint
settingsRouter.get('/diagnostics', requireAdmin, (_req, res) => {
  try {
    const stats = fs.statSync(dbFile);
    const tableCounts = {
      products: get('SELECT COUNT(*) AS c FROM products')?.c ?? 0,
      movements: get('SELECT COUNT(*) AS c FROM movements')?.c ?? 0,
      sales: get('SELECT COUNT(*) AS c FROM sales')?.c ?? 0,
      purchases: get('SELECT COUNT(*) AS c FROM purchases')?.c ?? 0,
      customers: get('SELECT COUNT(*) AS c FROM customers')?.c ?? 0,
      warehouses: get('SELECT COUNT(*) AS c FROM warehouses')?.c ?? 0,
      reconciliations: get('SELECT COUNT(*) AS c FROM stock_reconciliations')?.c ?? 0,
      auditLogs: get('SELECT COUNT(*) AS c FROM universal_audit_logs')?.c ?? 0,
    };

    res.json({
      database: {
        file: 'nexus.db',
        size_bytes: stats.size,
        size_formatted: `${(stats.size / (1024 * 1024)).toFixed(2)} MB`,
        last_modified: stats.mtime,
        status: 'healthy',
        journal_mode: 'WAL',
        tables: tableCounts,
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read database diagnostics', details: err.message });
  }
});

settingsRouter.post('/backup', requireAdmin, (_req, res) => {
  try {
    const backupDir = path.join(dataDir, 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `nexus-backup-${timestamp}.db`);

    fs.copyFileSync(dbFile, backupPath);
    const backupStats = fs.statSync(backupPath);

    res.json({
      ok: true,
      filename: path.basename(backupPath),
      size_bytes: backupStats.size,
      created_at: new Date().toISOString(),
      message: 'Local database backup generated successfully.'
    });
  } catch (err) {
    res.status(500).json({ error: 'Database backup failed', details: err.message });
  }
});
