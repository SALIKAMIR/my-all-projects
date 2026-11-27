import { Hono } from 'hono'
import { privateJson } from '../auth'
import type { AppContext } from '../env'

export const reportsRouter = new Hono<AppContext>()

reportsRouter.get('/summary', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const range = c.req.query('range') || 'all'

  let timeFilter = 0
  if (range === '30d') timeFilter = Date.now() - 30 * 86_400_000
  else if (range === '90d') timeFilter = Date.now() - 90 * 86_400_000
  else if (range === 'ytd') timeFilter = new Date(new Date().getFullYear(), 0, 1).getTime()

  const leadsQuery = timeFilter > 0
    ? db.prepare(`SELECT status, source, COUNT(*) as count, SUM(value) as val FROM leads WHERE owner_sub = ? AND created_at >= ? GROUP BY status, source`).bind(owner, timeFilter)
    : db.prepare(`SELECT status, source, COUNT(*) as count, SUM(value) as val FROM leads WHERE owner_sub = ? GROUP BY status, source`).bind(owner)

  const dealsQuery = timeFilter > 0
    ? db.prepare(`SELECT stage, COUNT(*) as count, SUM(value) as val FROM deals WHERE owner_sub = ? AND updated_at >= ? GROUP BY stage`).bind(owner, timeFilter)
    : db.prepare(`SELECT stage, COUNT(*) as count, SUM(value) as val FROM deals WHERE owner_sub = ? GROUP BY stage`).bind(owner)

  const quotesQuery = timeFilter > 0
    ? db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val FROM quotations WHERE owner_sub = ? AND created_at >= ? GROUP BY status`).bind(owner, timeFilter)
    : db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val FROM quotations WHERE owner_sub = ? GROUP BY status`).bind(owner)

  const ordersQuery = timeFilter > 0
    ? db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val FROM sales_orders WHERE owner_sub = ? AND created_at >= ? GROUP BY status`).bind(owner, timeFilter)
    : db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val FROM sales_orders WHERE owner_sub = ? GROUP BY status`).bind(owner)

  const invoicesQuery = timeFilter > 0
    ? db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val, SUM(amount_paid) as paid, SUM(balance_due) as due FROM invoices WHERE owner_sub = ? AND created_at >= ? GROUP BY status`).bind(owner, timeFilter)
    : db.prepare(`SELECT status, COUNT(*) as count, SUM(total) as val, SUM(amount_paid) as paid, SUM(balance_due) as due FROM invoices WHERE owner_sub = ? GROUP BY status`).bind(owner)

  const [leadsRes, dealsRes, quotesRes, ordersRes, invoicesRes] = await Promise.all([
    leadsQuery.all(),
    dealsQuery.all(),
    quotesQuery.all(),
    ordersQuery.all(),
    invoicesQuery.all(),
  ])

  return privateJson(c, {
    leadsByStatus: leadsRes.results,
    dealsByStage: dealsRes.results,
    quotationsByStatus: quotesRes.results,
    salesOrdersByStatus: ordersRes.results,
    invoicesByStatus: invoicesRes.results,
    range,
    generatedAt: Date.now(),
  })
})

// Revenue & Financial Forecasting (Transparent & Explainable Calculations)
reportsRouter.get('/forecast', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub

  // Fetch open deals with their stage & value
  const dealsRes = await db
    .prepare(
      `SELECT d.id, d.title, d.stage, d.value, d.close_date, co.name AS company_name
       FROM deals d
       LEFT JOIN companies co ON co.id = d.company_id
       WHERE d.owner_sub = ? AND d.stage NOT IN ('won', 'lost')
       ORDER BY d.value DESC`,
    )
    .bind(owner)
    .all<{ id: string; title: string; stage: string; value: number; close_date: string | null; company_name: string | null }>()

  const deals = dealsRes.results || []

  // Stage probabilities
  const stageWeights: Record<string, number> = {
    lead: 0.1,
    qualified: 0.35,
    proposal: 0.6,
    negotiation: 0.8,
  }

  let totalPipelineValue = 0
  let weightedForecast = 0
  let commitForecast = 0 // Deals in negotiation (>= 80%)
  let bestCaseForecast = 0 // Deals in proposal or negotiation (>= 60%)

  const categorizedDeals = deals.map((d) => {
    const val = Number(d.value || 0)
    const prob = stageWeights[d.stage] ?? 0.2
    const weighted = Math.round(val * prob)

    totalPipelineValue += val
    weightedForecast += weighted

    if (d.stage === 'negotiation') {
      commitForecast += val
    }
    if (d.stage === 'proposal' || d.stage === 'negotiation') {
      bestCaseForecast += val
    }

    return {
      id: d.id,
      title: d.title,
      company: d.company_name,
      stage: d.stage,
      value: val,
      probability: Math.round(prob * 100),
      weightedValue: weighted,
      closeDate: d.close_date,
    }
  })

  // Invoiced & collected metrics
  const financialTotals = await db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(total), 0) FROM invoices WHERE owner_sub = ?) as total_invoiced,
         (SELECT COALESCE(SUM(balance_due), 0) FROM invoices WHERE owner_sub = ? AND status != 'paid') as total_receivable,
         (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE owner_sub = ? AND status = 'completed') as total_collected`,
    )
    .bind(owner, owner, owner)
    .first<{ total_invoiced: number; total_receivable: number; total_collected: number }>()

  return privateJson(c, {
    methodology: 'Transparent Probability-Weighted Stage Model',
    explanation: 'Weights: Lead (10%), Qualified (35%), Proposal (60%), Negotiation (80%). Commit = Negotiation; Best Case = Proposal + Negotiation.',
    summary: {
      totalPipelineValue,
      weightedForecast: Math.round(weightedForecast),
      commitForecast,
      bestCaseForecast,
      totalInvoiced: Number(financialTotals?.total_invoiced ?? 0),
      totalReceivable: Number(financialTotals?.total_receivable ?? 0),
      totalCollected: Number(financialTotals?.total_collected ?? 0),
      activeOpportunityCount: deals.length,
    },
    opportunities: categorizedDeals,
    generatedAt: Date.now(),
  })
})

// Invoices Aging & Collections Report
reportsRouter.get('/invoices-aging', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const today = new Date().toISOString().slice(0, 10)

  const rows = await db
    .prepare(
      `SELECT id, invoice_number, customer_name, total, amount_paid, balance_due, due_date, status,
              CASE
                WHEN balance_due <= 0 THEN 'paid'
                WHEN due_date >= ? THEN 'current'
                WHEN julianday(?) - julianday(due_date) <= 30 THEN 'overdue_1_30'
                WHEN julianday(?) - julianday(due_date) <= 60 THEN 'overdue_31_60'
                ELSE 'overdue_60_plus'
              END AS aging_bucket
       FROM invoices
       WHERE owner_sub = ? AND status != 'void'
       ORDER BY due_date ASC`,
    )
    .bind(today, today, today, owner)
    .all()

  const buckets = {
    current: 0,
    overdue_1_30: 0,
    overdue_31_60: 0,
    overdue_60_plus: 0,
    paid: 0,
  }

  for (const inv of rows.results as Array<{ balance_due: number; aging_bucket: keyof typeof buckets }>) {
    if (buckets[inv.aging_bucket] !== undefined) {
      buckets[inv.aging_bucket] += Number(inv.balance_due || 0)
    }
  }

  return privateJson(c, {
    agingSummary: buckets,
    invoices: rows.results,
    generatedAt: Date.now(),
  })
})

// CSV Export Endpoint for Reports
reportsRouter.get('/export', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const type = c.req.query('type') || 'deals'

  if (type === 'invoices') {
    const rows = await db.prepare(`SELECT invoice_number, customer_name, issue_date, due_date, subtotal, tax_amount, total, amount_paid, balance_due, status FROM invoices WHERE owner_sub = ?`).bind(owner).all()
    const csvHeader = 'Invoice Number,Customer Name,Issue Date,Due Date,Subtotal,Tax,Total,Amount Paid,Balance Due,Status\n'
    const csvRows = (rows.results as Array<Record<string, unknown>>)
      .map((r) => `"${r.invoice_number}","${r.customer_name}","${r.issue_date}","${r.due_date}",${r.subtotal},${r.tax_amount},${r.total},${r.amount_paid},${r.balance_due},"${r.status}"`)
      .join('\n')

    return new Response(csvHeader + csvRows, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="invoices_report_${Date.now()}.csv"`,
      },
    })
  }

  // Default: Deals
  const rows = await db.prepare(`SELECT title, value, stage, close_date, created_at FROM deals WHERE owner_sub = ?`).bind(owner).all()
  const csvHeader = 'Deal Title,Value,Stage,Close Date,Created Timestamp\n'
  const csvRows = (rows.results as Array<Record<string, unknown>>)
    .map((r) => `"${r.title}",${r.value},"${r.stage}","${r.close_date || ''}",${r.created_at}`)
    .join('\n')

  return new Response(csvHeader + csvRows, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="deals_report_${Date.now()}.csv"`,
    },
  })
})
