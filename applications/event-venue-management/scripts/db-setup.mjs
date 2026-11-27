#!/usr/bin/env node
/** Explicit database setup: schema push, constraints, demo seed. */
import { ensureDatabase } from './ensure-db.mjs';

const ok = await ensureDatabase();
process.exit(ok ? 0 : 1);
