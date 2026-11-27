// Canonical SQLite schema for the Inventory Management database.
//
// The DDL lives in database/schemas/001_core.sql so it can be reviewed, diffed
// and inspected by database tooling; migrate() applies it idempotently
// (every statement is CREATE ... IF NOT EXISTS).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const SCHEMA_FILE = path.join(here, '..', 'database', 'schemas', '001_core.sql');

export const SCHEMA_SQL = fs.readFileSync(SCHEMA_FILE, 'utf8');
