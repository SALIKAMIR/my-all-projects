import {
  Kysely,
  PostgresDialect,
  sql,
  createFunctionModule,
  expressionBuilder,
  type ExpressionBuilder,
  type FunctionModule,
  type RawBuilder,
  type SchemaModule,
  type SqlBool,
} from 'kysely';
import { createSchemaHelpers, type SchemaHelpers } from './schema.js';
import { Pool } from 'pg';
import { readFileSync } from 'fs';

// ---------------------------------------------------------------------------
// Dynamic-port DB connection using OS-assigned service (when started by our launcher)
// ---------------------------------------------------------------------------

function envVarNumber(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw && /^-?\d+$/.test(raw)) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function envVarBool(key: string, fallback: boolean): boolean {
  const v = process.env[key];
  if (v === '1' || v === 'true') return true;
  if (v === '0' || v === 'false') return false;
  return fallback;
}

/**
 * When the launcher starts PostgreSQL on an OS-assigned port (port 0), it writes a marker
 * file with the actual assigned port. This keeps the app and DB decoupled and avoids fixed
 * ports on the application side as well.
 */
function readAssignedDbPort(): number | null {
  const markerPath = process.env.ESENZIAT_DB_PORT_MARKER;
  if (!markerPath) return null;

  try {
    const raw = readFileSync(markerPath, 'utf8').trim();
    const port = Number(raw);
    if (Number.isFinite(port) && port > 0) return port;
  } catch {
    // marker missing or unreadable; fall back to env
  }
  return null;
}

function buildDatabaseUrl(): string {
  // Explicit env wins, then marker file, then default local dev
  const explicit = process.env.ESENZIAT_DATABASE_URL;
  if (explicit) return explicit;

  const markerPort = readAssignedDbPort();
  if (markerPort) {
    const user = process.env.PGUSER ?? 'postgres';
    const password = process.env.PGPASSWORD ?? 'esenziat_dev_pwd';
    const db = process.env.PGDATABASE ?? 'esenziat';
    const host = process.env.PGHOST ?? 'localhost';
    return `postgres://${user}:${password}@${host}:${markerPort}/${db}`;
  }

  // Default development connection (must match the PostgreSQL instance you start locally)
  const user = process.env.PGUSER ?? 'postgres';
  const password = process.env.PGPASSWORD ?? 'esenziat_dev_pwd';
  const host = process.env.PGHOST ?? 'localhost';
  const port = envVarNumber('PGPORT', 5432);
  const db = process.env.PGDATABASE ?? 'esenziat';
  return `postgres://${user}:${password}@${host}:${port}/${db}`;
}

// ---------------------------------------------------------------------------
// Kysely setup
// ---------------------------------------------------------------------------

type AnyTable = { [column: string]: any };

/**
 * Schemaless database shape.
 *
 * The runtime schema is created by the SQL migrations in ./migrations. Column-level types
 * will replace this placeholder once generated Kysely types are adopted, but each table is
 * intentionally permissive so queries remain usable in the meantime.
 */
export interface DB {
  [table: string]: AnyTable;
}

type TableName = Extract<keyof DB, string>;
type ExpressionHelpers = ExpressionBuilder<DB, TableName>;

/**
 * Query helpers exposed by the shared database handle.
 *
 * Routers compose conditions with these helpers and hand them to the Kysely query
 * builder, for example:
 *
 *   db.selectFrom('orders').selectAll().where(db.eq(db.ref('orders.id'), id))
 *
 * They only build SQL fragments, so they can be shared by every request.
 */
export interface DbHelpers {
  /** Binary comparison helpers used to compose WHERE conditions. */
  eq(lhs: unknown, rhs: unknown): SqlCondition;
  like(lhs: unknown, rhs: unknown): SqlCondition;
  lt(lhs: unknown, rhs: unknown): SqlCondition;
  lte(lhs: unknown, rhs: unknown): SqlCondition;
  gt(lhs: unknown, rhs: unknown): SqlCondition;
  gte(lhs: unknown, rhs: unknown): SqlCondition;
  isNull(expression: unknown): SqlCondition;
  isNotNull(expression: unknown): SqlCondition;
  and(...conditions: unknown[]): SqlCondition;
  or(...conditions: unknown[]): SqlCondition;
  ref: ExpressionHelpers['ref'];
  func: FunctionModule<DB, TableName>;
  /** `*` wildcard, for aggregate arguments such as `count(*)`. */
  star: () => RawBuilder<number>;
  /** `extract(<unit> from <expression>)` with a whitelisted date part. */
  extract: (unit: string, expression: unknown) => RawBuilder<number>;
  /** Executes a raw statement against this connection, e.g. a liveness probe. */
  executeQuery: (query: string) => Promise<void>;
}

export type SqlCondition = RawBuilder<SqlBool>;

export type Database = Kysely<DB> & DbHelpers & { schema: SchemaModule & SchemaHelpers };

const DATE_PART_UNITS = new Set([
  'year',
  'quarter',
  'month',
  'week',
  'day',
  'hour',
  'minute',
  'second',
  'dow',
  'doy',
  'epoch',
]);

function requireConditions(conditions: readonly unknown[], combinator: string): void {
  if (conditions.length === 0) {
    throw new Error(`Cannot combine zero conditions with ${combinator}`);
  }
}

function createHelpers(db: Kysely<DB>): DbHelpers {
  const expression = expressionBuilder<DB, TableName>();
  const func = createFunctionModule<DB, TableName>();

  return {
    eq: (lhs, rhs) => sql<SqlBool>`${lhs} = ${rhs}`,
    like: (lhs, rhs) => sql<SqlBool>`${lhs} like ${rhs}`,
    lt: (lhs, rhs) => sql<SqlBool>`${lhs} < ${rhs}`,
    lte: (lhs, rhs) => sql<SqlBool>`${lhs} <= ${rhs}`,
    gt: (lhs, rhs) => sql<SqlBool>`${lhs} > ${rhs}`,
    gte: (lhs, rhs) => sql<SqlBool>`${lhs} >= ${rhs}`,
    isNull: (valueToTest) => sql<SqlBool>`${valueToTest} is null`,
    isNotNull: (valueToTest) => sql<SqlBool>`${valueToTest} is not null`,
    and: (...items) => {
      const conditions = items.flat();
      requireConditions(conditions, 'and');
      return sql<SqlBool>`(${sql.join(conditions, sql` and `)})`;
    },
    or: (...items) => {
      const conditions = items.flat();
      requireConditions(conditions, 'or');
      return sql<SqlBool>`(${sql.join(conditions, sql` or `)})`;
    },
    get ref() {
      return expression.ref.bind(expression);
    },
    func,
    star: () => sql<number>`*`,
    extract: (unit, expressionToExtract) => {
      const datePart = unit.toLowerCase();
      if (!DATE_PART_UNITS.has(datePart)) {
        throw new Error(`Unsupported date part for extract: ${unit}`);
      }
      return sql<number>`extract(${sql.raw(datePart)} from ${expressionToExtract})`;
    },
    executeQuery: async (query) => {
      await sql`${sql.raw(query)}`.execute(db);
    },
  };
}

export function createDb(): Database {
  const dialect = new PostgresDialect({
    pool: new Pool({
      connectionString: buildDatabaseUrl(),
      min: envVarNumber('ESENZIAT_DATABASE_POOL_MIN', 2),
      max: envVarNumber('ESENZIAT_DATABASE_POOL_MAX', 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    }),
  });

  const db = new Kysely<DB>({
    dialect,
    log: envVarBool('ESENZIAT_DATABASE_LOG_QUERIES', true)
      ? (event) => {
          // eslint-disable-next-line no-console
          console.debug('[db]', event.query.sql, event.query.parameters);
        }
      : undefined,
  });

  // The declarative schema helpers and condition helpers live on the same handle, so
  // route modules can use db.schema.createTableColumn(...) and db.eq(...) directly.
  // `db.schema` is a prototype getter that returns a fresh SchemaModule each access, so the
  // module has to be pinned to the instance before the helpers are attached to it.
  const schemaModule = db.schema;
  Object.assign(schemaModule, createSchemaHelpers(db));
  Object.defineProperty(db, 'schema', {
    value: schemaModule,
    configurable: true,
    enumerable: false,
    writable: false,
  });

  return Object.assign(db, createHelpers(db)) as Database;
}

let _db: Database | null = null;

export function getDb(): Database {
  if (!_db) {
    _db = createDb();
  }
  return _db;
}

// ---------------------------------------------------------------------------
// Graceful shutdown of the pool (called by the owning process)
// ---------------------------------------------------------------------------

export async function shutdownDb(): Promise<void> {
  const db = _db;
  if (!db) return;
  try {
    await db.destroy();
  } catch (err) {
    console.error('[esenziat] error destroying db pool:', err);
  } finally {
    _db = null;
  }
}

