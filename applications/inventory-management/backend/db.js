import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_SQL } from './schema.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Batch 3 tables are additive. Running this SQL on every startup upgrades
// existing databases without touching rows that predate batch allocation.
export const BATCH_INTEGRITY_SQL = `
  CREATE TABLE IF NOT EXISTS sale_item_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_item_id INTEGER NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL,
    unit_cost REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_sale_item_batches_item ON sale_item_batches(sale_item_id);
  CREATE INDEX IF NOT EXISTS idx_sale_item_batches_batch ON sale_item_batches(batch_id);
  CREATE TABLE IF NOT EXISTS return_item_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_item_id INTEGER NOT NULL REFERENCES return_items(id) ON DELETE CASCADE,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_return_item_batches_item ON return_item_batches(return_item_id);
  CREATE INDEX IF NOT EXISTS idx_return_item_batches_batch ON return_item_batches(batch_id);
`;

export function ensureBatchIntegritySchema() {
  db.exec(BATCH_INTEGRITY_SQL);
}

// NEXUS_DB_PATH is the documented binding (platform/integration/registry.json).
// Honouring it keeps tests and alternative deployments off the live data file.
export const DB_FILE = process.env.NEXUS_DB_PATH
  ? path.resolve(process.env.NEXUS_DB_PATH)
  : path.join(here, '..', 'data', 'nexus.db');
export const DATA_DIR = path.dirname(DB_FILE);
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_FILE);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const get = (sql, ...params) => db.prepare(sql).get(...params);
export const run = (sql, ...params) => {
  const result = db.prepare(sql).run(...params);
  return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
};

/** Runs fn inside a transaction, rolling back on any throw. */
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

export function migrate() {
  db.exec(SCHEMA_SQL);
  ensureBatchIntegritySchema();

  // Columns added after the original schema; CREATE TABLE IF NOT EXISTS cannot add them.
  ensureColumn('sales', 'warehouse_id', 'INTEGER REFERENCES warehouses(id) ON DELETE SET NULL');
  ensureColumn('purchases', 'warehouse_id', 'INTEGER REFERENCES warehouses(id) ON DELETE SET NULL');
  ensureColumn('batches', 'updated_at', "TEXT NOT NULL DEFAULT ''");

  // handle legacy sales table that still has 'tax' column
  try {
    const col = db.prepare(`SELECT name FROM pragma_table_info('sales') WHERE name = 'tax'`).get();
    if (col) {
      db.exec(`
        CREATE TABLE sales_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_number TEXT NOT NULL UNIQUE,
          customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
          customer_name TEXT NOT NULL DEFAULT 'Walk-in',
          customer_gstin TEXT DEFAULT '',
          shipping_state TEXT DEFAULT '',
          payment_method TEXT NOT NULL DEFAULT 'card',
          subtotal REAL NOT NULL DEFAULT 0,
          discount REAL NOT NULL DEFAULT 0,
          gst_total REAL NOT NULL DEFAULT 0,
          cess REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          cost_total REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO sales_new (id, order_number, customer_name, payment_method, subtotal, discount, total, cost_total, created_at)
          SELECT id, order_number, customer_name, payment_method, subtotal, discount, total, cost_total, created_at FROM sales;
        DROP TABLE sales;
        ALTER TABLE sales_new RENAME TO sales;
      `);
    }
  } catch {
    // table may already have been migrated; ignore
  }

  // Re-apply because the legacy sales rebuild above recreates the table.
  ensureColumn('sales', 'warehouse_id', 'INTEGER REFERENCES warehouses(id) ON DELETE SET NULL');
  ensureColumn('purchases', 'warehouse_id', 'INTEGER REFERENCES warehouses(id) ON DELETE SET NULL');
  ensureColumn('batches', 'updated_at', "TEXT NOT NULL DEFAULT ''");

  // seed default company settings
  try {
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('company_name', 'Fabric Bazaar')`).run();
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('company_gstin', '')`).run();
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('company_address', '')`).run();
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('company_state', '')`).run();
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('default_gst_rate', '5')`).run();
    db.prepare(`INSERT OR IGNORE INTO company_settings (key, value) VALUES ('currency', 'INR')`).run();
  } catch { /* already seeded */ }
}

function ensureColumn(table, column, definition) {
  try {
    const exists = db.prepare(`SELECT name FROM pragma_table_info('${table}') WHERE name = ?`).get(column);
    if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch {
    // A schema created in the same run may already contain the column.
  }
}

export function logActivity({ action, entity, entityId = null, details = '', tone = 'cyan', actor = 'operator' }) {
  run(
    'INSERT INTO activity (action, entity, entity_id, details, tone) VALUES (?, ?, ?, ?, ?)',
    action, entity, entityId, details, tone,
  );
  try {
    run(
      'INSERT INTO universal_audit_logs (event_type, entity_type, entity_id, actor, summary, before_state, after_state) VALUES (?, ?, ?, ?, ?, ?, ?)',
      action,
      entity,
      String(entityId || ''),
      actor,
      details,
      null,
      null
    );
  } catch {
    // Graceful fallback if audit log table is pending migration in transient states
  }
}

export function recordAuditLog({ eventType, entityType, entityId, actor = 'operator', summary, beforeState = null, afterState = null }) {
  try {
    run(
      'INSERT INTO universal_audit_logs (event_type, entity_type, entity_id, actor, summary, before_state, after_state) VALUES (?, ?, ?, ?, ?, ?, ?)',
      eventType,
      entityType,
      String(entityId),
      actor,
      summary,
      beforeState ? JSON.stringify(beforeState) : null,
      afterState ? JSON.stringify(afterState) : null
    );
  } catch (e) {
    console.error('Audit log recording failed:', e);
  }
}
