import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { env } from '../config/env.js';

export type SqlRow = Record<string, unknown>;

export interface SqlClient {
  query<T = SqlRow>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
}

let pool: pg.Pool | null = null;
let pglite: PGlite | null = null;
let readyPromise: Promise<void> | null = null;
let engineLabel = '';

async function createPglite(): Promise<PGlite> {
  await fs.mkdir(path.dirname(env.pgliteDir), { recursive: true });
  const instance = new PGlite(env.pgliteDir);
  await instance.waitReady;
  return instance;
}

export async function initDb(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    if (env.databaseUrl) {
      pool = new pg.Pool({ connectionString: env.databaseUrl, max: 10 });
      await pool.query('SELECT 1');
      engineLabel = 'postgresql';
    } else {
      pglite = await createPglite();
      engineLabel = 'pglite (embedded PostgreSQL)';
    }
  })();
  return readyPromise;
}

export function dbEngine(): string {
  return engineLabel;
}

function assertReady(): void {
  if (!pool && !pglite) {
    throw new Error('Database not initialised. Call initDb() during bootstrap.');
  }
}

export const db: SqlClient = {
  async query<T = SqlRow>(text: string, params: unknown[] = []) {
    assertReady();
    if (pool) {
      const result = await pool.query(text, params as unknown[]);
      return { rows: result.rows as T[] };
    }
    const result = await pglite!.query(text, params as unknown[]);
    return { rows: result.rows as T[] };
  },
  async exec(sql: string) {
    assertReady();
    if (pool) {
      await pool.query(sql);
      return;
    }
    await pglite!.exec(sql);
  },
};

export async function withTransaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> {
  assertReady();
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const tx: SqlClient = {
        async query<R = SqlRow>(text: string, params: unknown[] = []) {
          const res = await client.query(text, params);
          return { rows: res.rows as R[] };
        },
        async exec(sql: string) {
          await client.query(sql);
        },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return pglite!.transaction(async (tx) => {
    const wrapped: SqlClient = {
      async query<R = SqlRow>(text: string, params: unknown[] = []) {
        const res = await tx.query(text, params as unknown[]);
        return { rows: res.rows as R[] };
      },
      async exec(sql: string) {
        await tx.exec(sql);
      },
    };
    return fn(wrapped);
  });
}

export function sqlIdentifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) {
    throw new Error(`Unsafe SQL identifier: ${value}`);
  }
  return `"${value}"`;
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (pglite) {
    await pglite.close();
    pglite = null;
  }
  readyPromise = null;
}
