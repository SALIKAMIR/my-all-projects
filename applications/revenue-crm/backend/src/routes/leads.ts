import { Hono } from 'hono'
import { privateJson } from '../auth'
import { createNotification, hueFor, id, logAudit, mapLead, now } from '../db'
import type { AppContext } from '../env'

export const leads = new Hono<AppContext>()

const PAGE = 25

leads.get('/', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const status = c.req.query('status')
  const priority = c.req.query('priority')
  const source = c.req.query('source')
  const sort = c.req.query('sort') === 'value' ? 'value DESC' : c.req.query('sort') === 'name' ? 'first_name ASC, last_name ASC' : 'created_at DESC'
  const page = Math.max(0, Number(c.req.query('page') ?? 0))
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query('pageSize') ?? PAGE)))

  const where: string[] = ['owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push(`(first_name || ' ' || last_name LIKE ? OR email LIKE ? OR company LIKE ?)`)
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like)
  }
  if (status && status !== 'all') {
    where.push('status = ?')
    binds.push(status)
  }
  if (priority && priority !== 'all') {
    where.push('priority = ?')
    binds.push(priority)
  }
  if (source && source !== 'all') {
    where.push('source = ?')
    binds.push(source)
  }

  const clause = where.join(' AND ')
  const [rows, count] = await db.batch([
    db.prepare(`SELECT * FROM leads WHERE ${clause} ORDER BY ${sort} LIMIT ? OFFSET ?`).bind(...binds, pageSize, page * pageSize),
    db.prepare(`SELECT COUNT(*) AS n FROM leads WHERE ${clause}`).bind(...binds),
  ])

  return privateJson(c, {
    items: (rows.results as Record<string, unknown>[]).map(mapLead),
    total: Number((count.results[0] as { n: number }).n),
    page,
    pageSize,
  })
})

leads.post('/', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<Record<string, unknown>>()
  const firstName = String(input.firstName || '').trim().slice(0, 80)
  if (!firstName) return c.json({ error: 'First name is required' }, 400)

  const leadId = id()
  const currentTime = now()

  await db
    .prepare(
      `INSERT INTO leads (
        id, owner_sub, first_name, last_name, email, phone, company, title, source, status,
        priority, assigned_to, value, industry, location, website, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      leadId,
      owner,
      firstName,
      String(input.lastName || '').trim().slice(0, 80),
      input.email ? String(input.email).trim().slice(0, 120) : null,
      input.phone ? String(input.phone).trim().slice(0, 40) : null,
      input.company ? String(input.company).trim().slice(0, 100) : null,
      input.title ? String(input.title).trim().slice(0, 100) : null,
      input.source ? String(input.source).trim() : 'Website',
      input.status ? String(input.status).trim() : 'new',
      input.priority ? String(input.priority).trim() : 'medium',
      input.assignedTo ? String(input.assignedTo).trim() : null,
      Math.max(0, Math.round(Number(input.value || 0))),
      input.industry ? String(input.industry).trim() : null,
      input.location ? String(input.location).trim() : null,
      input.website ? String(input.website).trim() : null,
      input.notes ? String(input.notes).trim() : null,
      currentTime,
      currentTime,
    )
    .run()

  await logAudit(db, owner, 'CREATE_LEAD', 'lead', leadId, { name: `${firstName} ${input.lastName || ''}`.trim() })

  const row = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).first()
  return privateJson(c, { lead: mapLead(row as Record<string, unknown>) }, 201)
})

leads.get('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const leadId = c.req.param('id')
  const row = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).first()
  if (!row) return c.json({ error: 'Lead not found' }, 404)
  return privateJson(c, { lead: mapLead(row as Record<string, unknown>) })
})

leads.patch('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const leadId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).first()
  if (!existing) return c.json({ error: 'Lead not found' }, 404)

  const input = await c.req.json<Record<string, unknown>>()
  const currentTime = now()

  await db
    .prepare(
      `UPDATE leads SET
        first_name = COALESCE(?, first_name),
        last_name = COALESCE(?, last_name),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone),
        company = COALESCE(?, company),
        title = COALESCE(?, title),
        source = COALESCE(?, source),
        status = COALESCE(?, status),
        priority = COALESCE(?, priority),
        value = COALESCE(?, value),
        industry = COALESCE(?, industry),
        location = COALESCE(?, location),
        website = COALESCE(?, website),
        notes = COALESCE(?, notes),
        updated_at = ?
      WHERE owner_sub = ? AND id = ?`,
    )
    .bind(
      input.firstName !== undefined ? String(input.firstName).trim().slice(0, 80) : null,
      input.lastName !== undefined ? String(input.lastName).trim().slice(0, 80) : null,
      input.email !== undefined ? (input.email ? String(input.email).trim().slice(0, 120) : null) : null,
      input.phone !== undefined ? (input.phone ? String(input.phone).trim().slice(0, 40) : null) : null,
      input.company !== undefined ? (input.company ? String(input.company).trim().slice(0, 100) : null) : null,
      input.title !== undefined ? (input.title ? String(input.title).trim().slice(0, 100) : null) : null,
      input.source !== undefined ? String(input.source).trim() : null,
      input.status !== undefined ? String(input.status).trim() : null,
      input.priority !== undefined ? String(input.priority).trim() : null,
      input.value !== undefined ? Math.max(0, Math.round(Number(input.value))) : null,
      input.industry !== undefined ? String(input.industry).trim() : null,
      input.location !== undefined ? String(input.location).trim() : null,
      input.website !== undefined ? String(input.website).trim() : null,
      input.notes !== undefined ? String(input.notes).trim() : null,
      currentTime,
      owner,
      leadId,
    )
    .run()

  const updated = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).first()
  return privateJson(c, { lead: mapLead(updated as Record<string, unknown>) })
})

// Lead Conversion Endpoint with Robust Duplicate Detection & Linking
leads.post('/:id/convert', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const leadId = c.req.param('id')
  const lead = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).first<Record<string, unknown>>()
  if (!lead) return c.json({ error: 'Lead not found' }, 404)
  if (lead.converted_at) return c.json({ error: 'Lead is already converted' }, 400)

  const currentTime = now()
  const statements: D1PreparedStatement[] = []

  // 1. Check or link Company (avoid duplicate company)
  let companyId: string | null = null
  const companyName = lead.company ? String(lead.company).trim() : null

  if (companyName) {
    const existingCompany = await db
      .prepare(`SELECT id FROM companies WHERE owner_sub = ? AND LOWER(name) = LOWER(?) LIMIT 1`)
      .bind(owner, companyName)
      .first<{ id: string }>()

    if (existingCompany) {
      companyId = existingCompany.id
    } else {
      companyId = id()
      // Note: `domain` column is used (schema has domain, not website)
      statements.push(
        db
          .prepare(
            `INSERT INTO companies (id, owner_sub, name, domain, industry, location, hue, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            companyId,
            owner,
            companyName,
            lead.website ? String(lead.website).trim() : null,
            lead.industry ? String(lead.industry).trim() : null,
            lead.location ? String(lead.location).trim() : null,
            hueFor(companyName),
            currentTime,
            currentTime,
          ),
      )
    }
  }

  // 2. Check or link Contact (avoid duplicate contact by email)
  let contactId: string | null = null
  const leadEmail = lead.email ? String(lead.email).trim() : null

  if (leadEmail) {
    const existingContact = await db
      .prepare(`SELECT id FROM contacts WHERE owner_sub = ? AND LOWER(email) = LOWER(?) LIMIT 1`)
      .bind(owner, leadEmail)
      .first<{ id: string }>()

    if (existingContact) {
      contactId = existingContact.id
    }
  }

  if (!contactId) {
    contactId = id()
    statements.push(
      db
        .prepare(
          `INSERT INTO contacts (id, owner_sub, company_id, first_name, last_name, email, phone, title, status, hue, last_activity_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
        )
        .bind(
          contactId,
          owner,
          companyId,
          lead.first_name,
          lead.last_name || '',
          leadEmail,
          lead.phone ? String(lead.phone).trim() : null,
          lead.title ? String(lead.title).trim() : null,
          hueFor(`${lead.first_name} ${lead.last_name || ''}`),
          currentTime,
          currentTime,
          currentTime,
        ),
    )
  }

  // 3. Create Deal if value > 0 or explicitly requested
  let dealId: string | null = null
  const dealValue = Math.max(0, Math.round(Number(lead.value || 0)))
  if (dealValue > 0) {
    dealId = id()
    const dealTitle = `${lead.first_name} ${lead.last_name || ''} Deal`.trim()
    statements.push(
      db
        .prepare(
          `INSERT INTO deals (id, owner_sub, title, company_id, contact_id, value, stage, position, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'qualified', 0, ?, ?)`,
        )
        .bind(dealId, owner, dealTitle, companyId, contactId, dealValue, currentTime, currentTime),
      db
        .prepare(
          `INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, company_id, lead_id, created_at)
           VALUES (?, ?, 'created', ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id(),
          owner,
          `Opportunity created from converted lead: ${dealTitle}`,
          contactId,
          dealId,
          companyId,
          leadId,
          currentTime,
        ),
    )
  }

  // 4. Update Lead with conversion references
  statements.push(
    db
      .prepare(
        `UPDATE leads SET
          status = 'converted',
          converted_at = ?,
          converted_contact_id = ?,
          converted_company_id = ?,
          converted_deal_id = ?,
          updated_at = ?
         WHERE owner_sub = ? AND id = ?`,
      )
      .bind(currentTime, contactId, companyId, dealId, currentTime, owner, leadId),
  )

  // Execute transaction
  await db.batch(statements)

  await logAudit(db, owner, 'CONVERT_LEAD', 'lead', leadId, { contactId, companyId, dealId })
  await createNotification(
    db,
    owner,
    'Lead Converted Successfully',
    `Lead ${lead.first_name} ${lead.last_name || ''} was converted to contact${dealId ? ' and opportunity' : ''}.`,
    'success',
    `/contacts/${contactId}`,
  )

  return privateJson(c, {
    success: true,
    leadId,
    contactId,
    companyId,
    dealId,
  })
})

leads.delete('/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const leadId = c.req.param('id')
  await db.prepare(`DELETE FROM leads WHERE owner_sub = ? AND id = ?`).bind(owner, leadId).run()
  await logAudit(db, owner, 'DELETE_LEAD', 'lead', leadId)
  return c.body(null, 204)
})
