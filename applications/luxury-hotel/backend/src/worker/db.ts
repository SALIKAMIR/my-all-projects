import { MIGRATIONS } from './migrations.generated'

export type Env = {
  ASSETS: Fetcher
  DB: D1Database
}

export type Row = Record<string, unknown>

let migratedAt = -1

/**
 * Applies every versioned migration once per database. Migration files live in
 * `migrations/` and are bundled at build time (Workers have no filesystem).
 * Each migration is recorded in `_migrations` so restarts are cheap and safe.
 */
export async function ensureSchema(db: D1Database): Promise<void> {
  if (migratedAt === MIGRATIONS.length) return
  await db.prepare('CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)').run()
  const rows = await db.prepare('SELECT id FROM _migrations').all<{ id: string }>()
  const applied = new Set((rows.results ?? []).map((r) => r.id))
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue
    const statements: string[] = []
    let current = ''
    let inSingle = false
    const lines = migration.sql.split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.startsWith('--')) continue
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (ch === "'") {
          if (inSingle && line[i + 1] === "'") {
            current += "''"
            i++
            continue
          }
          inSingle = !inSingle
        }
        if (ch === ';' && !inSingle) {
          const stmt = current.trim()
          if (stmt) statements.push(stmt)
          current = ''
          continue
        }
        current += ch
      }
      current += '\n'
    }
    const tail = current.trim()
    if (tail) statements.push(tail)
    for (const statement of statements) {
      await db.prepare(statement).run()
    }
    await db.prepare('INSERT OR IGNORE INTO _migrations (id, applied_at) VALUES (?, ?)').bind(migration.id, nowISO()).run()
  }
  migratedAt = MIGRATIONS.length
}

export const nowISO = () => new Date().toISOString()
export const money = (n: number) => Math.round(n * 100) / 100

export type Param = string | number | null

export async function all<T = Row>(db: D1Database, sql: string, params: Param[] = []): Promise<T[]> {
  const result = await db.prepare(sql).bind(...params).all<T>()
  return result.results ?? []
}

export async function one<T = Row>(db: D1Database, sql: string, params: Param[] = []): Promise<T | null> {
  return (await db.prepare(sql).bind(...params).first<T>()) ?? null
}

export async function run(db: D1Database, sql: string, params: Param[] = []) {
  return db.prepare(sql).bind(...params).run()
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** A booking reference that is not guessable in bulk and is easy to read out. */
export function reference(prefix: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return `${prefix}-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')}`
}

export function token(bytes = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
}

export type Property = {
  id: string
  name: string
  currency: string
  city_tax_per_adult_night: number
  tax_rate: number
  tax_note: string | null
  check_in_time: string
  check_out_time: string
  settings: Record<string, unknown>
}

export async function getProperty(db: D1Database): Promise<Property> {
  const row = await one<Record<string, unknown>>(db, 'SELECT * FROM properties ORDER BY created_at LIMIT 1')
  if (!row) throw new Error('No property configured')
  return {
    id: String(row.id),
    name: String(row.name),
    currency: String(row.currency ?? 'CHF'),
    city_tax_per_adult_night: Number(row.city_tax_per_adult_night ?? 0),
    tax_rate: Number(row.tax_rate ?? 0),
    tax_note: (row.tax_note as string | null) ?? null,
    check_in_time: String(row.check_in_time ?? '15:00'),
    check_out_time: String(row.check_out_time ?? '11:00'),
    settings: parseJson<Record<string, unknown>>(row.settings_json, {}),
  }
}

export async function audit(
  db: D1Database,
  propertyId: string,
  actor: string,
  action: string,
  entityType: string,
  entityId: string | null,
  detail?: string | null,
) {
  await run(
    db,
    'INSERT INTO audit_logs (id, property_id, actor, action, entity_type, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?,?)',
    [crypto.randomUUID(), propertyId, actor, action, entityType, entityId, detail ?? null, nowISO()],
  )
}

export async function notify(
  db: D1Database,
  input: {
    propertyId: string
    kind: string
    title: string
    body?: string
    entityType?: string
    entityId?: string
    roleScope?: string
  },
) {
  // In-app delivery only. Email/SMS adapters are separate and report their own
  // status; nothing here claims a message was delivered.
  await run(
    db,
    'INSERT INTO notifications (id, property_id, kind, title, body, entity_type, entity_id, role_scope, delivery_status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [
      crypto.randomUUID(),
      input.propertyId,
      input.kind,
      input.title,
      input.body ?? null,
      input.entityType ?? null,
      input.entityId ?? null,
      input.roleScope ?? null,
      'in_app',
      nowISO(),
    ],
  )
}
