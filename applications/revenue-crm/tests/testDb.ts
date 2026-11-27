import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface MockD1PreparedStatement {
  bind(...values: unknown[]): MockD1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<{ success: boolean; meta: { changes: number } }>
}

export interface MockD1Database {
  prepare(sql: string): MockD1PreparedStatement
  batch(statements: MockD1PreparedStatement[]): Promise<unknown[]>
  exec(sql: string): Promise<void>
  rawSqlite: DatabaseSync
}

export function createBlankTestD1(): MockD1Database {
  const sqlite = new DatabaseSync(':memory:')

  function createPreparedStatement(sql: string, bindings: unknown[] = []): MockD1PreparedStatement {
    return {
      bind(...values: unknown[]) {
        return createPreparedStatement(sql, values)
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        try {
          const stmt = sqlite.prepare(sql)
          const row = stmt.get(...(bindings as any)) as Record<string, unknown> | undefined
          if (!row) return null
          if (colName) return (row[colName] ?? null) as T
          return row as T
        } catch (err) {
          throw new Error(`D1 first() query failed: ${sql}\nError: ${String(err)}`)
        }
      },
      async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
        try {
          const stmt = sqlite.prepare(sql)
          const results = stmt.all(...(bindings as any)) as T[]
          return { results }
        } catch (err) {
          throw new Error(`D1 all() query failed: ${sql}\nError: ${String(err)}`)
        }
      },
      async run(): Promise<{ success: boolean; meta: { changes: number } }> {
        try {
          const stmt = sqlite.prepare(sql)
          const result = stmt.run(...(bindings as any))
          return { success: true, meta: { changes: Number(result.changes) } }
        } catch (err) {
          throw new Error(`D1 run() query failed: ${sql}\nError: ${String(err)}`)
        }
      },
    }
  }

  const d1: MockD1Database = {
    rawSqlite: sqlite,
    prepare(sql: string) {
      return createPreparedStatement(sql)
    },
    async batch(statements: MockD1PreparedStatement[]) {
      const results = []
      sqlite.exec('BEGIN TRANSACTION')
      try {
        for (const s of statements) {
          results.push(await s.run())
        }
        sqlite.exec('COMMIT')
        return results
      } catch (e) {
        sqlite.exec('ROLLBACK')
        throw e
      }
    },
    async exec(sql: string) {
      sqlite.exec(sql)
    },
  }

  return d1
}

export function createTestD1(): MockD1Database {
  const d1 = createBlankTestD1()
  const sqlite = d1.rawSqlite
  const rootDir = process.cwd()
  const m1 = readFileSync(join(rootDir, 'database', 'migrations', '0001_initial_schema.sql'), 'utf8')
  const m2 = readFileSync(join(rootDir, 'database', 'migrations', '0002_invoices_and_payments.sql'), 'utf8')
  const m3 = readFileSync(join(rootDir, 'database', 'migrations', '0003_indexes_and_integrity.sql'), 'utf8')

  sqlite.exec(m1)
  sqlite.exec(m2)
  sqlite.exec(m3)

  sqlite.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);
INSERT OR IGNORE INTO _migrations VALUES ('0001_initial_schema', ${Date.now()});
INSERT OR IGNORE INTO _migrations VALUES ('0002_invoices_and_payments', ${Date.now()});
INSERT OR IGNORE INTO _migrations VALUES ('0003_indexes_and_integrity', ${Date.now()});`)

  return d1
}
