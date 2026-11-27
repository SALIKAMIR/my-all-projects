import { Hono } from 'hono'

import { privateJson } from '../auth'
import {
  ACTIVITY_SELECT,
  CONTACT_SELECT,
  DEAL_SELECT,
  hueFor,
  id,
  logAudit,
  mapActivity,
  mapCompany,
  mapContact,
  mapDeal,
  mapInvoice,
  now,
} from '../db'
import type { AppContext } from '../env'

export const companies = new Hono<AppContext>()

const COMPANY_SELECT = `
  SELECT co.*,
    (SELECT COUNT(*) FROM contacts c WHERE c.company_id = co.id AND c.owner_sub = co.owner_sub) AS contact_count,
    (SELECT COUNT(*) FROM deals d WHERE d.company_id = co.id AND d.owner_sub = co.owner_sub AND d.stage NOT IN ('won','lost')) AS deal_count,
    (SELECT COALESCE(SUM(value),0) FROM deals d WHERE d.company_id = co.id AND d.owner_sub = co.owner_sub AND d.stage NOT IN ('won','lost')) AS open_value
  FROM companies co`

companies.get('/', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const sortParam = c.req.query('sort')
  const page = Math.max(0, Number(c.req.query('page') ?? 0))
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query('pageSize') ?? 25)))

  let sort = 'co.name ASC'
  if (sortParam === 'revenue') sort = 'co.annual_revenue DESC'
  else if (sortParam === 'recent') sort = 'co.created_at DESC'
  else if (sortParam === 'value') sort = 'open_value DESC'

  const where: string[] = ['co.owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push('(co.name LIKE ? OR co.domain LIKE ? OR co.industry LIKE ? OR co.city LIKE ?)')
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like, like)
  }

  const clause = where.join(' AND ')
  const [rows, count] = await db.batch([
    db.prepare(`${COMPANY_SELECT} WHERE ${clause} ORDER BY ${sort} LIMIT ? OFFSET ?`).bind(...binds, pageSize, page * pageSize),
    db.prepare(`SELECT COUNT(*) AS n FROM companies co WHERE ${clause}`).bind(...binds),
  ])

  return privateJson(c, {
    items: (rows.results as Record<string, unknown>[]).map(mapCompany),
    total: Number((count.results[0] as { n: number }).n),
    page,
    pageSize,
  })
})

companies.get('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const companyId = c.req.param('id')
  const [row, people, deals, activities, invoices] = await db.batch([
    db.prepare(`${COMPANY_SELECT} WHERE co.owner_sub = ? AND co.id = ?`).bind(owner, companyId),
    db.prepare(`${CONTACT_SELECT} WHERE c.owner_sub = ? AND c.company_id = ? ORDER BY c.last_activity_at DESC`).bind(owner, companyId),
    db.prepare(`${DEAL_SELECT} WHERE d.owner_sub = ? AND d.company_id = ? ORDER BY d.updated_at DESC`).bind(owner, companyId),
    db.prepare(`${ACTIVITY_SELECT} WHERE a.owner_sub = ? AND a.company_id = ? ORDER BY a.created_at DESC LIMIT 30`).bind(owner, companyId),
    db.prepare(`SELECT * FROM invoices WHERE owner_sub = ? AND company_id = ? ORDER BY created_at DESC LIMIT 20`).bind(owner, companyId),
  ])
  const company = row.results[0]
  if (!company) return c.json({ error: 'Company not found.' }, 404)
  return privateJson(c, {
    company: mapCompany(company as Record<string, unknown>),
    contacts: (people.results as Record<string, unknown>[]).map(mapContact),
    deals: (deals.results as Record<string, unknown>[]).map(mapDeal),
    activities: (activities.results as Record<string, unknown>[]).map(mapActivity),
    invoices: (invoices.results as Record<string, unknown>[]).map((r) => mapInvoice(r)),
  })
})

type CompanyInput = {
  name?: string
  domain?: string | null
  industry?: string | null
  size?: string | null
  annualRevenue?: number | null
  phone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  location?: string | null
  description?: string | null
  status?: string
}

companies.post('/', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<CompanyInput>()
  const name = input.name?.trim().slice(0, 100)
  if (!name) return c.json({ error: 'Company name is required.' }, 400)
  const companyId = id()
  const t = now()

  await db
    .prepare(
      `INSERT INTO companies (
        id, owner_sub, name, domain, industry, size, annual_revenue, phone, email,
        address, city, country, location, description, status, hue, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      companyId,
      owner,
      name,
      input.domain?.trim().slice(0, 120) || null,
      input.industry?.trim().slice(0, 60) || null,
      input.size?.trim().slice(0, 40) || null,
      input.annualRevenue ? Math.max(0, Math.round(Number(input.annualRevenue))) : null,
      input.phone?.trim().slice(0, 40) || null,
      input.email?.trim().slice(0, 120) || null,
      input.address?.trim().slice(0, 200) || null,
      input.city?.trim().slice(0, 80) || null,
      input.country?.trim().slice(0, 80) || null,
      input.location?.trim().slice(0, 100) || null,
      input.description?.trim().slice(0, 1000) || null,
      input.status || 'active',
      hueFor(name),
      t,
      t,
    )
    .run()

  await logAudit(db, owner, 'CREATE_COMPANY', 'company', companyId, { name })
  const row = await db.prepare(`${COMPANY_SELECT} WHERE co.owner_sub = ? AND co.id = ?`).bind(owner, companyId).first()
  return privateJson(c, { company: mapCompany(row as Record<string, unknown>) }, 201)
})

companies.patch('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const companyId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM companies WHERE owner_sub = ? AND id = ?`).bind(owner, companyId).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Company not found.' }, 404)

  const input = await c.req.json<CompanyInput>()
  const name = (input.name ?? (existing.name as string)).trim().slice(0, 100)
  if (!name) return c.json({ error: 'Company name is required.' }, 400)
  const t = now()

  await db
    .prepare(
      `UPDATE companies SET
        name = ?, domain = ?, industry = ?, size = ?, annual_revenue = ?,
        phone = ?, email = ?, address = ?, city = ?, country = ?, location = ?,
        description = ?, status = ?, updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(
      name,
      input.domain === undefined ? (existing.domain as string | null) : input.domain?.trim().slice(0, 120) || null,
      input.industry === undefined ? (existing.industry as string | null) : input.industry?.trim().slice(0, 60) || null,
      input.size === undefined ? (existing.size as string | null) : input.size?.trim().slice(0, 40) || null,
      input.annualRevenue === undefined ? (existing.annual_revenue as number | null) : input.annualRevenue ? Math.max(0, Math.round(Number(input.annualRevenue))) : null,
      input.phone === undefined ? (existing.phone as string | null) : input.phone?.trim().slice(0, 40) || null,
      input.email === undefined ? (existing.email as string | null) : input.email?.trim().slice(0, 120) || null,
      input.address === undefined ? (existing.address as string | null) : input.address?.trim().slice(0, 200) || null,
      input.city === undefined ? (existing.city as string | null) : input.city?.trim().slice(0, 80) || null,
      input.country === undefined ? (existing.country as string | null) : input.country?.trim().slice(0, 80) || null,
      input.location === undefined ? (existing.location as string | null) : input.location?.trim().slice(0, 100) || null,
      input.description === undefined ? (existing.description as string | null) : input.description?.trim().slice(0, 1000) || null,
      input.status === undefined ? (existing.status as string) : input.status,
      t,
      owner,
      companyId,
    )
    .run()

  await logAudit(db, owner, 'UPDATE_COMPANY', 'company', companyId, { name })
  const row = await db.prepare(`${COMPANY_SELECT} WHERE co.owner_sub = ? AND co.id = ?`).bind(owner, companyId).first()
  return privateJson(c, { company: mapCompany(row as Record<string, unknown>) })
})

companies.delete('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const companyId = c.req.param('id')
  await db.batch([
    db.prepare(`UPDATE contacts SET company_id = NULL WHERE owner_sub = ? AND company_id = ?`).bind(owner, companyId),
    db.prepare(`UPDATE deals SET company_id = NULL WHERE owner_sub = ? AND company_id = ?`).bind(owner, companyId),
    db.prepare(`DELETE FROM companies WHERE owner_sub = ? AND id = ?`).bind(owner, companyId),
  ])
  await logAudit(db, owner, 'DELETE_COMPANY', 'company', companyId)
  return privateJson(c, { ok: true })
})
