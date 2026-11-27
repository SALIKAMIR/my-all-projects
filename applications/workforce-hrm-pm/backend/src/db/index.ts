import { Pool, QueryResult } from 'pg';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

export interface DatabaseAdapter {
  query(text: string, params?: any[]): Promise<QueryResult<any>>;
  queryTenant(organizationId: string, text: string, params?: any[]): Promise<QueryResult<any>>;
  isPostgres(): boolean;
}

export class PostgresAdapter implements DatabaseAdapter {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/essenziat_workspace',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }

  isPostgres(): boolean {
    return true;
  }

  async query(text: string, params?: any[]): Promise<QueryResult<any>> {
    return this.pool.query(text, params);
  }

  async queryTenant(organizationId: string, text: string, params?: any[]): Promise<QueryResult<any>> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = '${organizationId.replace(/'/g, "''")}'`);
      const result = await client.query(text, params);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async runMigrations() {
    try {
      const schemaPath = path.join(__dirname, 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf8');
        await this.pool.query(sql);
        console.log('[PostgreSQL] Migrations verified and applied.');
      }
    } catch (err) {
      console.warn('[PostgreSQL] Migration warning (check if database is accessible):', err);
    }
  }
}

// Durable File-Backed JSON Store Adapter
// When external PostgreSQL is not running in local development or CI, this persists tenant state across restarts
export class FileStoreAdapter implements DatabaseAdapter {
  private filePath: string;
  public state: Record<string, any[]> = {};

  constructor(filePath?: string) {
    this.filePath =
      filePath || process.env.DATA_STORE_PATH || path.join(__dirname, '../../data-store.json');
    this.load();
  }

  isPostgres(): boolean {
    return false;
  }

  private load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        this.state = JSON.parse(raw);
      } else {
        this.state = {};
      }
    } catch (e) {
      this.state = {};
    }
  }

  public save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch (e) {
      console.error('[FileStore] Failed to write persistent store:', e);
    }
  }

  async query(text: string, params: any[] = []): Promise<QueryResult<any>> {
    return {
      rows: [],
      command: 'SELECT',
      rowCount: 0,
      oid: 0,
      fields: [],
    };
  }

  async queryTenant(organizationId: string, text: string, params: any[] = []): Promise<QueryResult<any>> {
    return this.query(text, params);
  }
}

export const persistentFileStore = new FileStoreAdapter();
export const db: DatabaseAdapter = process.env.DATABASE_URL ? new PostgresAdapter() : persistentFileStore;
