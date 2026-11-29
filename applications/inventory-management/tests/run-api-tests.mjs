// Runs the API suite against a throwaway database so `npm test` can never write
// to the real data/nexus.db. backend/db.js reads NEXUS_DB_PATH when it loads,
// so the variable must be set before the suite is imported.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'essenziat-inventory-test-'))
process.env.NEXUS_DB_PATH = join(dir, 'test-nexus.db')

try {
  await import('./api.test.js')
  await import('./stock-integrity.test.js')
  await import('./batch-integrity.test.js')
  await import('./auth.test.js')
} finally {
  // Best effort: Windows may still hold the SQLite handle, which leaves a small
  // file in the OS temp directory rather than touching application data.
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* temp file only */
  }
}
