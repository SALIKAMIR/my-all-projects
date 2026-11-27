import { Hono } from 'hono'

import { privateJson } from '../auth'
import { ACTIVITY_SELECT, DEAL_SELECT, TASK_SELECT, mapActivity, mapDeal, mapTask, now } from '../db'
import type { AppContext } from '../env'
import { clearWorkspace, seedWorkspace } from '../seed'
import type { DealStage, Me, Overview } from '@shared/types'

export const workspace = new Hono<AppContext>()

async function ensureWorkspace(db: D1Database, owner: string, name: string) {
  const row = await db.prepare(`SELECT name, seeded_at FROM workspaces WHERE owner_sub = ?`).bind(owner).first<{ name: string; seeded_at: number | null }>()
  if (row) return row
  await db.prepare(`INSERT INTO workspaces (owner_sub, name, created_at) VALUES (?, ?, ?)`).bind(owner, name, now()).run()
  await seedWorkspace(db, owner)
  return { name, seeded_at: now() }
}

workspace.get('/me', async (c) => {
  const user = c.get('user')
  const db = c.get('db')
  const ws = await ensureWorkspace(db, user.sub, `${user.name?.split(' ')[0] ?? 'Enterprise'}'s Revenue OS`)
  const body: Me = {
    user: { sub: user.sub, name: user.name, email: user.email, picture: user.picture },
    workspace: { name: ws.name, seededAt: ws.seeded_at },
    capabilities: {
      database: true,
      files: Boolean(c.env.FILES),
      auth: c.env.FREEBUFF_CLIENT_ID ? 'freebuff' : 'development',
    },
  }
  return privateJson(c, body)
})

workspace.patch('/workspace', async (c) => {
  const { name } = await c.req.json<{ name?: string }>()
  const clean = name?.trim().slice(0, 60)
  if (!clean) return c.json({ error: 'Name is required.' }, 400)
  await c.get('db').prepare(`UPDATE workspaces SET name = ? WHERE owner_sub = ?`).bind(clean, c.get('user').sub).run()
  return privateJson(c, { ok: true })
})

workspace.post('/workspace/reset', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await clearWorkspace(db, owner)
  await seedWorkspace(db, owner)
  return privateJson(c, { ok: true })
})

workspace.delete('/workspace/data', async (c) => {
  await clearWorkspace(c.get('db'), c.get('user').sub)
  return privateJson(c, { ok: true })
})

workspace.get('/backup/export', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const format = c.req.query('format') || 'json'

  const [companies, contacts, leads, deals, tasks, activities, products, quotations, salesOrders, invoices, payments] = await Promise.all([
    db.prepare(`SELECT * FROM companies WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM contacts WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM leads WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM deals WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM tasks WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM activities WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM products WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM quotations WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM sales_orders WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM invoices WHERE owner_sub = ?`).bind(owner).all(),
    db.prepare(`SELECT * FROM payments WHERE owner_sub = ?`).bind(owner).all(),
  ])

  const payload = {
    exportedAt: new Date().toISOString(),
    owner,
    companies: companies.results,
    contacts: contacts.results,
    leads: leads.results,
    deals: deals.results,
    tasks: tasks.results,
    activities: activities.results,
    products: products.results,
    quotations: quotations.results,
    salesOrders: salesOrders.results,
    invoices: invoices.results,
    payments: payments.results,
  }

  if (format === 'json') {
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="essenziat_revenue_os_backup_${Date.now()}.json"`,
      },
    })
  }

  return privateJson(c, payload)
})

workspace.get('/overview', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const range = c.req.query('range') || '30d'
  const t = now()

  let days = 30
  if (range === '90d') days = 90
  else if (range === 'ytd') {
    const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime()
    days = Math.max(1, Math.round((t - startOfYear) / 86_400_000))
  } else if (range === '12m') {
    days = 365
  }
  const cutoffTime = t - days * 86_400_000

  const startOfMonth = new Date(t)
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)
  const startOfLast = new Date(startOfMonth)
  startOfLast.setMonth(startOfLast.getMonth() - 1)
  const month = startOfMonth.toISOString().slice(0, 10)
  const lastMonth = startOfLast.toISOString().slice(0, 10)

  // Start of current quarter
  const currentQMonth = Math.floor(startOfMonth.getMonth() / 3) * 3
  const startOfQuarter = new Date(startOfMonth.getFullYear(), currentQMonth, 1).toISOString().slice(0, 10)

  const sixMonths = new Date(startOfMonth)
  sixMonths.setMonth(sixMonths.getMonth() - 5)

  const [
    pipeline,
    wonThis,
    wonLast,
    wonQuarter,
    wonAllTimeRes,
    openDeals,
    newContacts,
    tasksDue,
    stages,
    revenue,
    activity,
    tasks,
    topCompaniesRes,
    wonCountRes,
    lostCountRes,
    invoiceTotalsRes,
    paymentTotalsRes,
    recentDealsRes,
  ] = await db.batch([
    // 0: Active pipeline sum
    db.prepare(`SELECT COALESCE(SUM(value), 0) AS v FROM deals WHERE owner_sub = ? AND stage NOT IN ('won','lost')`).bind(owner),
    // 1: Won this month
    db.prepare(`SELECT COALESCE(SUM(value), 0) AS v FROM deals WHERE owner_sub = ? AND stage = 'won' AND close_date >= ?`).bind(owner, month),
    // 2: Won last month
    db.prepare(`SELECT COALESCE(SUM(value), 0) AS v FROM deals WHERE owner_sub = ? AND stage = 'won' AND close_date >= ? AND close_date < ?`).bind(owner, lastMonth, month),
    // 3: Won this quarter
    db.prepare(`SELECT COALESCE(SUM(value), 0) AS v FROM deals WHERE owner_sub = ? AND stage = 'won' AND close_date >= ?`).bind(owner, startOfQuarter),
    // 4: Won ALL TIME (FIXED: genuine database aggregation)
    db.prepare(`SELECT COALESCE(SUM(value), 0) AS v FROM deals WHERE owner_sub = ? AND stage = 'won'`).bind(owner),
    // 5: Open deals count
    db.prepare(`SELECT COUNT(*) AS n FROM deals WHERE owner_sub = ? AND stage NOT IN ('won','lost')`).bind(owner),
    // 6: New contacts in range
    db.prepare(`SELECT COUNT(*) AS n FROM contacts WHERE owner_sub = ? AND created_at >= ?`).bind(owner, cutoffTime),
    // 7: Tasks due
    db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE owner_sub = ? AND done_at IS NULL AND due_at IS NOT NULL AND due_at <= ?`).bind(owner, t + 86_400_000),
    // 8: Stage totals
    db.prepare(`SELECT stage, COUNT(*) AS n, COALESCE(SUM(value),0) AS v FROM deals WHERE owner_sub = ? GROUP BY stage`).bind(owner),
    // 9: Revenue monthly series
    db.prepare(
      `SELECT substr(close_date, 1, 7) AS ym, COALESCE(SUM(value),0) AS v FROM deals
       WHERE owner_sub = ? AND stage = 'won' AND close_date >= ? GROUP BY ym ORDER BY ym`,
    ).bind(owner, sixMonths.toISOString().slice(0, 10)),
    // 10: Recent activities
    db.prepare(`${ACTIVITY_SELECT} WHERE a.owner_sub = ? ORDER BY a.created_at DESC LIMIT 8`).bind(owner),
    // 11: Upcoming tasks
    db.prepare(`${TASK_SELECT} WHERE t.owner_sub = ? AND t.done_at IS NULL ORDER BY t.due_at IS NULL, t.due_at ASC LIMIT 6`).bind(owner),
    // 12: Top companies with active open pipeline value (FIXED: real aggregation)
    db.prepare(
      `SELECT co.id, co.name, co.hue,
              COALESCE(SUM(d.value), 0) AS open_value,
              COUNT(d.id) AS deal_count
       FROM companies co
       LEFT JOIN deals d ON d.company_id = co.id AND d.owner_sub = co.owner_sub AND d.stage NOT IN ('won','lost')
       WHERE co.owner_sub = ?
       GROUP BY co.id, co.name, co.hue
       ORDER BY open_value DESC, deal_count DESC
       LIMIT 5`,
    ).bind(owner),
    // 13: Won deals count
    db.prepare(`SELECT COUNT(*) AS n FROM deals WHERE owner_sub = ? AND stage = 'won'`).bind(owner),
    // 14: Lost deals count
    db.prepare(`SELECT COUNT(*) AS n FROM deals WHERE owner_sub = ? AND stage = 'lost'`).bind(owner),
    // 15: Invoicing summary (total invoiced and balance due)
    db.prepare(`SELECT COALESCE(SUM(total), 0) AS invoiced, COALESCE(SUM(balance_due), 0) AS outstanding FROM invoices WHERE owner_sub = ?`).bind(owner),
    // 16: Payments collected summary
    db.prepare(`SELECT COALESCE(SUM(amount), 0) AS collected FROM payments WHERE owner_sub = ? AND status = 'completed'`).bind(owner),
    // 17: Recent deals
    db.prepare(`${DEAL_SELECT} WHERE d.owner_sub = ? ORDER BY d.updated_at DESC LIMIT 5`).bind(owner),
  ])

  const months: { label: string; value: number }[] = []
  const byMonth = new Map((revenue.results as { ym: string; v: number }[]).map((r) => [r.ym, Number(r.v)]))
  for (let i = 0; i < 6; i++) {
    const d = new Date(sixMonths)
    d.setMonth(d.getMonth() + i)
    const key = d.toISOString().slice(0, 7)
    months.push({ label: d.toLocaleString('en', { month: 'short' }), value: byMonth.get(key) ?? 0 })
  }

  const stageRows = stages.results as { stage: DealStage; n: number; v: number }[]
  const stageProbabilities: Record<DealStage, number> = {
    lead: 0.1,
    qualified: 0.35,
    proposal: 0.6,
    negotiation: 0.8,
    won: 1.0,
    lost: 0.0,
  }

  let weightedPipelineValue = 0
  for (const row of stageRows) {
    if (row.stage !== 'won' && row.stage !== 'lost') {
      weightedPipelineValue += Number(row.v) * (stageProbabilities[row.stage] ?? 0.2)
    }
  }

  const wonDealsCount = Number((wonCountRes.results[0] as { n: number })?.n ?? 0)
  const lostDealsCount = Number((lostCountRes.results[0] as { n: number })?.n ?? 0)
  const totalClosed = wonDealsCount + lostDealsCount
  const winRate = totalClosed > 0 ? Math.round((wonDealsCount / totalClosed) * 100) : 0

  const wonAllTimeVal = Number((wonAllTimeRes.results[0] as { v: number })?.v ?? 0)
  const openDealsCount = Number((openDeals.results[0] as { n: number })?.n ?? 0)
  const pipelineVal = Number((pipeline.results[0] as { v: number })?.v ?? 0)
  const averageDealSize = openDealsCount > 0 ? Math.round(pipelineVal / openDealsCount) : 0

  const invoiceRow = invoiceTotalsRes.results[0] as { invoiced: number; outstanding: number } | undefined
  const paymentRow = paymentTotalsRes.results[0] as { collected: number } | undefined

  const topCompaniesList = (topCompaniesRes.results as Array<{ id: string; name: string; hue: number; open_value: number; deal_count: number }>).map((r) => ({
    id: r.id,
    name: r.name,
    hue: Number(r.hue ?? 220),
    openValue: Number(r.open_value ?? 0),
    dealCount: Number(r.deal_count ?? 0),
  }))

  const body: Overview = {
    kpis: {
      pipelineValue: pipelineVal,
      weightedPipelineValue: Math.round(weightedPipelineValue),
      wonThisMonth: Number((wonThis.results[0] as { v: number })?.v ?? 0),
      wonLastMonth: Number((wonLast.results[0] as { v: number })?.v ?? 0),
      wonThisQuarter: Number((wonQuarter.results[0] as { v: number })?.v ?? 0),
      wonAllTime: wonAllTimeVal,
      openDeals: openDealsCount,
      newContacts: Number((newContacts.results[0] as { n: number })?.n ?? 0),
      tasksDue: Number((tasksDue.results[0] as { n: number })?.n ?? 0),
      averageDealSize,
      winRate,
      totalInvoiced: Number(invoiceRow?.invoiced ?? 0),
      totalCollected: Number(paymentRow?.collected ?? 0),
      outstandingInvoices: Number(invoiceRow?.outstanding ?? 0),
    },
    revenueSeries: months,
    stageTotals: (['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as DealStage[]).map((stage) => {
      const row = stageRows.find((r) => r.stage === stage)
      return { stage, count: Number(row?.n ?? 0), value: Number(row?.v ?? 0) }
    }),
    recentActivity: (activity.results as Record<string, unknown>[]).map(mapActivity),
    upcomingTasks: (tasks.results as Record<string, unknown>[]).map(mapTask),
    topCompanies: topCompaniesList,
    recentDeals: (recentDealsRes.results as Record<string, unknown>[]).map(mapDeal),
  }
  return privateJson(c, body)
})

workspace.get('/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  if (q.length < 1) {
    return privateJson(c, {
      contacts: [],
      companies: [],
      deals: [],
      leads: [],
      tasks: [],
      quotations: [],
      invoices: [],
      payments: [],
    })
  }
  const db = c.get('db')
  const owner = c.get('user').sub
  const like = `%${q.replace(/[%_]/g, '')}%`

  const [contacts, companies, deals, leads, tasks, quotations, invoices, payments] = await db.batch([
    db
      .prepare(
        `SELECT id, first_name, last_name, email, hue FROM contacts WHERE owner_sub = ? AND (first_name || ' ' || last_name LIKE ? OR email LIKE ?) ORDER BY last_activity_at DESC LIMIT 5`,
      )
      .bind(owner, like, like),
    db.prepare(`SELECT id, name, domain, hue FROM companies WHERE owner_sub = ? AND name LIKE ? ORDER BY name LIMIT 5`).bind(owner, like),
    db.prepare(`SELECT id, title, stage, value FROM deals WHERE owner_sub = ? AND title LIKE ? ORDER BY updated_at DESC LIMIT 5`).bind(owner, like),
    db
      .prepare(
        `SELECT id, first_name, last_name, company, status, value FROM leads WHERE owner_sub = ? AND (first_name || ' ' || last_name LIKE ? OR company LIKE ?) ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(owner, like, like),
    db.prepare(`SELECT id, title, due_at, done_at FROM tasks WHERE owner_sub = ? AND title LIKE ? ORDER BY created_at DESC LIMIT 5`).bind(owner, like),
    db
      .prepare(
        `SELECT id, quote_number, customer_name, total, status FROM quotations WHERE owner_sub = ? AND (quote_number LIKE ? OR customer_name LIKE ?) ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(owner, like, like),
    db
      .prepare(
        `SELECT id, invoice_number, customer_name, total, balance_due, status FROM invoices WHERE owner_sub = ? AND (invoice_number LIKE ? OR customer_name LIKE ?) ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(owner, like, like),
    db
      .prepare(
        `SELECT id, payment_number, customer_name, amount, payment_method FROM payments WHERE owner_sub = ? AND (payment_number LIKE ? OR customer_name LIKE ?) ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(owner, like, like),
  ])

  return privateJson(c, {
    contacts: (contacts.results as Record<string, unknown>[]).map((r) => ({
      id: r.id,
      name: `${r.first_name} ${r.last_name}`.trim(),
      email: r.email,
      hue: r.hue,
    })),
    companies: companies.results,
    deals: deals.results,
    leads: leads.results,
    tasks: tasks.results,
    quotations: quotations.results,
    invoices: invoices.results,
    payments: payments.results,
  })
})
