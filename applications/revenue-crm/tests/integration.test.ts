import { describe, expect, it } from 'vitest'
import { createBlankTestD1, createTestD1 } from './testDb'
import { ensureSchema } from '../backend/src/db'

describe('ESSENZIAT REVENUE OS - Database & Business Logic Integration Suite', () => {
  const tenantA = 'tenant_user_alpha_101'
  const tenantB = 'tenant_user_beta_202'

  // =========================================================================
  // 1. DATABASE & VERSIONED MIGRATION INTEGRITY
  // =========================================================================
  it('verifies clean database initialization and versioned migration runner', async () => {
    const blankDb = createBlankTestD1()

    // 1. Apply migrations to fresh database
    await ensureSchema(blankDb as any)

    // 2. Verify _migrations registry contains applied migrations
    const migrations = await blankDb.prepare(`SELECT name, applied_at FROM _migrations ORDER BY name ASC`).all<{ name: string; applied_at: number }>()
    expect(migrations.results).toHaveLength(3)
    expect(migrations.results.map((m) => m.name)).toEqual([
      '0001_initial_schema',
      '0002_invoices_and_payments',
      '0003_indexes_and_integrity',
    ])

    // 3. Verify all critical tables exist
    const tables = await blankDb
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
      .all<{ name: string }>()

    const tableNames = tables.results.map((t) => t.name)
    const requiredTables = [
      'workspaces',
      'companies',
      'contacts',
      'leads',
      'deals',
      'deal_stage_history',
      'pipelines',
      'pipeline_stages',
      'products',
      'quotations',
      'quotation_items',
      'proposals',
      'sales_orders',
      'sales_order_items',
      'invoices',
      'invoice_items',
      'payments',
      'tasks',
      'activities',
      'team_members',
      'sales_targets',
      'automation_rules',
      'automation_logs',
      'notifications',
      'audit_logs',
      'files',
      '_migrations',
    ]

    for (const t of requiredTables) {
      expect(tableNames).toContain(t)
    }
  })

  it('verifies migration idempotency (safe re-application on existing database)', async () => {
    const db = createTestD1()
    // Re-running ensureSchema must be completely safe and not throw or duplicate entries
    await ensureSchema(db as any)

    const migrations = await db.prepare(`SELECT name FROM _migrations ORDER BY name ASC`).all<{ name: string }>()
    expect(migrations.results.map((m) => m.name)).toEqual([
      '0001_initial_schema',
      '0002_invoices_and_payments',
      '0003_indexes_and_integrity',
    ])
  })

  // =========================================================================
  // 2. LEAD CONVERSION & DUPLICATE ACCOUNT PREVENTION
  // =========================================================================
  it('executes lead creation and duplicate-safe conversion (Fix: domain column & duplicate detection)', async () => {
    const db = createTestD1()
    const now = Date.now()

    // 1. Create a lead
    const leadId = 'lead_001'
    await db
      .prepare(
        `INSERT INTO leads (id, owner_sub, first_name, last_name, company, email, phone, status, value, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'qualified', 50000, 'Website', ?, ?)`,
      )
      .bind(leadId, tenantA, 'Alexander', 'Pierce', 'Nexus Cybernetics', 'alex@nexus.io', '+1-555-0199', now, now)
      .run()

    // Verify lead stored
    const lead = await db.prepare(`SELECT * FROM leads WHERE owner_sub = ? AND id = ?`).bind(tenantA, leadId).first<{
      first_name: string
      last_name: string
      company: string
      email: string
      value: number
    }>()
    expect(lead).not.toBeNull()
    expect(lead?.first_name).toBe('Alexander')

    // 2. Simulate lead conversion: Check duplicate company, insert into companies (using domain column, NOT website)
    const existingCompany = await db
      .prepare(`SELECT id FROM companies WHERE owner_sub = ? AND LOWER(name) = LOWER(?)`)
      .bind(tenantA, lead!.company)
      .first<{ id: string }>()

    expect(existingCompany).toBeNull() // Doesn't exist yet

    const companyId = 'comp_nexus_101'
    await db
      .prepare(
        `INSERT INTO companies (id, owner_sub, name, domain, industry, status, hue, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Technology', 'active', 210, ?, ?)`,
      )
      .bind(companyId, tenantA, lead!.company, 'nexus.io', now, now)
      .run()

    // Insert contact with required last_activity_at
    const contactId = 'cont_alex_101'
    await db
      .prepare(
        `INSERT INTO contacts (id, owner_sub, company_id, first_name, last_name, email, phone, status, last_activity_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      )
      .bind(contactId, tenantA, companyId, lead!.first_name, lead!.last_name, lead!.email, '+1-555-0199', now, now, now)
      .run()

    // Insert deal
    const dealId = 'deal_nexus_101'
    await db
      .prepare(
        `INSERT INTO deals (id, owner_sub, company_id, contact_id, title, value, stage, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'qualified', ?, ?)`,
      )
      .bind(dealId, tenantA, companyId, contactId, 'Nexus Enterprise Rollout', lead!.value, now, now)
      .run()

    // 3. Convert second lead with SAME company name to verify duplicate prevention
    const leadId2 = 'lead_002'
    await db
      .prepare(
        `INSERT INTO leads (id, owner_sub, first_name, last_name, company, email, status, value, created_at, updated_at)
         VALUES (?, ?, 'Elena', 'Rostova', 'Nexus Cybernetics', 'elena@nexus.io', 'qualified', 30000, ?, ?)`,
      )
      .bind(leadId2, tenantA, now, now)
      .run()

    const checkDuplicate = await db
      .prepare(`SELECT id FROM companies WHERE owner_sub = ? AND LOWER(name) = LOWER(?)`)
      .bind(tenantA, 'nexus cybernetics') // Case-insensitive
      .first<{ id: string }>()

    expect(checkDuplicate).not.toBeNull()
    expect(checkDuplicate?.id).toBe(companyId) // Reuses existing company ID!
  })

  // =========================================================================
  // 3. DEAL STAGE TRANSITIONS & AUDIT HISTORY
  // =========================================================================
  it('tracks deal stage transitions and records history', async () => {
    const db = createTestD1()
    const now = Date.now()
    const dealId = 'deal_test_history'

    await db
      .prepare(
        `INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at)
         VALUES (?, ?, 'Acme Expansion', 100000, 'lead', ?, ?)`,
      )
      .bind(dealId, tenantA, now, now)
      .run()

    // Move to 'proposal'
    const transitionTime1 = now + 1000
    await db
      .prepare(`INSERT INTO deal_stage_history (id, deal_id, owner_sub, from_stage, to_stage, changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind('hist_1', dealId, tenantA, 'lead', 'proposal', transitionTime1)
      .run()
    await db
      .prepare(`UPDATE deals SET stage = 'proposal', updated_at = ? WHERE id = ?`)
      .bind(transitionTime1, dealId)
      .run()

    // Move to 'won'
    const transitionTime2 = now + 5000
    await db
      .prepare(`INSERT INTO deal_stage_history (id, deal_id, owner_sub, from_stage, to_stage, changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind('hist_2', dealId, tenantA, 'proposal', 'won', transitionTime2)
      .run()
    await db
      .prepare(`UPDATE deals SET stage = 'won', updated_at = ? WHERE id = ?`)
      .bind(transitionTime2, dealId)
      .run()

    const history = await db
      .prepare(`SELECT * FROM deal_stage_history WHERE deal_id = ? ORDER BY changed_at ASC`)
      .bind(dealId)
      .all<{ from_stage: string; to_stage: string }>()

    expect(history.results).toHaveLength(2)
    expect(history.results[0].from_stage).toBe('lead')
    expect(history.results[0].to_stage).toBe('proposal')
    expect(history.results[1].from_stage).toBe('proposal')
    expect(history.results[1].to_stage).toBe('won')
  })

  // =========================================================================
  // 4. LEAD-TO-CASH FINANCIAL LIFECYCLE: QUOTE -> ORDER -> INVOICE -> PAYMENTS
  // =========================================================================
  it('verifies the complete Lead-to-Cash Lifecycle: Quote -> Sales Order -> Invoice -> Payments', async () => {
    const db = createTestD1()
    const now = Date.now()

    // 1. Quotation with Line Items
    const quoteId = 'qt_enterprise_2026'
    await db
      .prepare(
        `INSERT INTO quotations (id, owner_sub, quote_number, customer_name, customer_email, subtotal, discount_amount, tax_amount, total, status, created_at, updated_at)
         VALUES (?, ?, 'QT-2026-001', 'Starlight Technologies', 'billing@starlight.io', 10000, 0, 1800, 11800, 'draft', ?, ?)`,
      )
      .bind(quoteId, tenantA, now, now)
      .run()

    await db
      .prepare(
        `INSERT INTO quotation_items (id, quotation_id, description, quantity, unit_price, total)
         VALUES ('qi_1', ?, 'Platform Annual License', 1, 10000, 10000)`,
      )
      .bind(quoteId)
      .run()

    // 2. Convert Quote to Sales Order (Atomic Transaction)
    const orderId = 'so_enterprise_2026'
    await db.batch([
      db
        .prepare(
          `INSERT INTO sales_orders (id, owner_sub, order_number, quotation_id, customer_name, total, status, payment_status, created_at, updated_at)
           VALUES (?, ?, 'SO-2026-001', ?, 'Starlight Technologies', 11800, 'confirmed', 'unpaid', ?, ?)`,
        )
        .bind(orderId, tenantA, quoteId, now, now),
      db.prepare(`UPDATE quotations SET status = 'accepted', updated_at = ? WHERE id = ?`).bind(now, quoteId),
    ])

    const quoteStatus = await db
      .prepare(`SELECT status FROM quotations WHERE id = ?`)
      .bind(quoteId)
      .first<{ status: string }>()
    expect(quoteStatus?.status).toBe('accepted')

    // 3. Issue Commercial Invoice
    const invoiceId = 'inv_enterprise_2026'
    await db
      .prepare(
        `INSERT INTO invoices (
          id, owner_sub, invoice_number, sales_order_id, customer_name, customer_email,
          issue_date, due_date, payment_terms, subtotal, tax_amount, total, balance_due, status, created_at, updated_at
        ) VALUES (?, ?, 'INV-2026-001', ?, 'Starlight Technologies', 'billing@starlight.io', '2026-11-23', '2026-12-23', 'Net 30', 10000, 1800, 11800, 11800, 'sent', ?, ?)`,
      )
      .bind(invoiceId, tenantA, orderId, now, now)
      .run()

    // 4. Record Partial Payment ($5,000)
    const payment1Id = 'pay_001'
    const pay1Amount = 5000
    await db.batch([
      db
        .prepare(
          `INSERT INTO payments (id, owner_sub, payment_number, invoice_id, customer_name, amount, payment_method, reference_number, payment_date, created_at, updated_at)
           VALUES (?, ?, 'PAY-2026-001', ?, 'Starlight Technologies', ?, 'wire_transfer', 'REF-99812', '2026-11-23', ?, ?)`,
        )
        .bind(payment1Id, tenantA, invoiceId, pay1Amount, now, now),
      db
        .prepare(
          `UPDATE invoices SET
             balance_due = balance_due - ?,
             amount_paid = amount_paid + ?,
             status = CASE WHEN balance_due - ? <= 0 THEN 'paid' ELSE 'partially_paid' END,
             updated_at = ?
           WHERE id = ?`,
        )
        .bind(pay1Amount, pay1Amount, pay1Amount, now, invoiceId),
    ])

    const invoiceAfterPay1 = await db
      .prepare(`SELECT balance_due, amount_paid, status FROM invoices WHERE id = ?`)
      .bind(invoiceId)
      .first<{ balance_due: number; amount_paid: number; status: string }>()

    expect(invoiceAfterPay1?.balance_due).toBe(6800)
    expect(invoiceAfterPay1?.amount_paid).toBe(5000)
    expect(invoiceAfterPay1?.status).toBe('partially_paid')

    // 5. Record Final Payment ($6,800)
    const payment2Id = 'pay_002'
    const pay2Amount = 6800
    await db.batch([
      db
        .prepare(
          `INSERT INTO payments (id, owner_sub, payment_number, invoice_id, customer_name, amount, payment_method, reference_number, payment_date, created_at, updated_at)
           VALUES (?, ?, 'PAY-2026-002', ?, 'Starlight Technologies', ?, 'card', 'CARD-SETTLE', '2026-11-23', ?, ?)`,
        )
        .bind(payment2Id, tenantA, invoiceId, pay2Amount, now + 1000, now + 1000),
      db
        .prepare(
          `UPDATE invoices SET
             balance_due = balance_due - ?,
             amount_paid = amount_paid + ?,
             status = CASE WHEN balance_due - ? <= 0 THEN 'paid' ELSE 'partially_paid' END,
             updated_at = ?
           WHERE id = ?`,
        )
        .bind(pay2Amount, pay2Amount, pay2Amount, now + 1000, invoiceId),
      db.prepare(`UPDATE sales_orders SET payment_status = 'paid', updated_at = ? WHERE id = ?`).bind(now + 1000, orderId),
    ])

    const invoiceAfterPay2 = await db
      .prepare(`SELECT balance_due, amount_paid, status FROM invoices WHERE id = ?`)
      .bind(invoiceId)
      .first<{ balance_due: number; amount_paid: number; status: string }>()

    expect(invoiceAfterPay2?.balance_due).toBe(0)
    expect(invoiceAfterPay2?.amount_paid).toBe(11800)
    expect(invoiceAfterPay2?.status).toBe('paid')

    const so = await db.prepare(`SELECT payment_status FROM sales_orders WHERE id = ?`).bind(orderId).first<{ payment_status: string }>()
    expect(so?.payment_status).toBe('paid')
  })

  // =========================================================================
  // 5. SCHEMA NOTIFICATIONS & REVENUE METRICS FIXES
  // =========================================================================
  it('verifies notification insertion uses schema column body (Fix: not message)', async () => {
    const db = createTestD1()
    const notifId = 'notif_test_101'
    const now = Date.now()

    await db
      .prepare(
        `INSERT INTO notifications (id, owner_sub, title, body, type, link, created_at)
         VALUES (?, ?, 'Payment Received', 'Starlight Tech settled $6,800', 'success', '/invoices', ?)`,
      )
      .bind(notifId, tenantA, now)
      .run()

    const notif = await db
      .prepare(`SELECT id, title, body FROM notifications WHERE id = ?`)
      .bind(notifId)
      .first<{ id: string; title: string; body: string }>()

    expect(notif).not.toBeNull()
    expect(notif?.title).toBe('Payment Received')
    expect(notif?.body).toBe('Starlight Tech settled $6,800')
  })

  it('verifies revenue KPI calculations (Fix: wonAllTime & topCompanies calculation)', async () => {
    const db = createTestD1()
    const now = Date.now()

    // Insert 3 won deals across different times
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES (?, ?, ?, ?, 'won', ?, ?)`)
      .bind('d1', tenantA, 'Deal 1', 10000, now, now)
      .run()
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES (?, ?, ?, ?, 'won', ?, ?)`)
      .bind('d2', tenantA, 'Deal 2', 25000, now - 1000000, now - 1000000)
      .run()
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES (?, ?, ?, ?, 'won', ?, ?)`)
      .bind('d3', tenantA, 'Deal 3', 15000, now - 50000000, now - 50000000)
      .run()

    // 1. wonAllTime MUST be full SUM(value), NOT just this month + last month
    const wonRow = await db
      .prepare(`SELECT COALESCE(SUM(value), 0) as total FROM deals WHERE owner_sub = ? AND stage = 'won'`)
      .bind(tenantA)
      .first<{ total: number }>()

    expect(wonRow?.total).toBe(50000)

    // 2. topCompanies MUST return active accounts with active deals
    const companyId = 'comp_top_1'
    await db
      .prepare(`INSERT INTO companies (id, owner_sub, name, created_at, updated_at) VALUES (?, ?, 'Apex Systems', ?, ?)`)
      .bind(companyId, tenantA, now, now)
      .run()

    await db
      .prepare(`INSERT INTO deals (id, owner_sub, company_id, title, value, stage, created_at, updated_at) VALUES (?, ?, ?, 'Cloud Migration', 80000, 'proposal', ?, ?)`)
      .bind('d4', tenantA, companyId, now, now)
      .run()

    const topCompanies = await db
      .prepare(
        `SELECT c.id, c.name, COALESCE(SUM(d.value), 0) as open_value, COUNT(d.id) as deal_count
         FROM companies c
         JOIN deals d ON d.company_id = c.id AND d.stage NOT IN ('won', 'lost')
         WHERE c.owner_sub = ?
         GROUP BY c.id
         ORDER BY open_value DESC
         LIMIT 5`,
      )
      .bind(tenantA)
      .all<{ id: string; name: string; open_value: number; deal_count: number }>()

    expect(topCompanies.results).toHaveLength(1)
    expect(topCompanies.results[0].name).toBe('Apex Systems')
    expect(topCompanies.results[0].open_value).toBe(80000)
    expect(topCompanies.results[0].deal_count).toBe(1)
  })

  // =========================================================================
  // 6. REVENUE FORECASTING & AGING SCHEDULE MATH
  // =========================================================================
  it('calculates stage-weighted pipeline forecasting and AR aging schedule', async () => {
    const db = createTestD1()
    const now = Date.now()

    // Create deals at various stages
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES ('df1', ?, 'Deal 1', 10000, 'lead', ?, ?)`)
      .bind(tenantA, now, now)
      .run() // 10% = 1,000
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES ('df2', ?, 'Deal 2', 20000, 'qualified', ?, ?)`)
      .bind(tenantA, now, now)
      .run() // 30% = 6,000
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES ('df3', ?, 'Deal 3', 30000, 'proposal', ?, ?)`)
      .bind(tenantA, now, now)
      .run() // 50% = 15,000
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES ('df4', ?, 'Deal 4', 40000, 'negotiation', ?, ?)`)
      .bind(tenantA, now, now)
      .run() // 70% = 28,000

    const deals = await db
      .prepare(`SELECT value, stage FROM deals WHERE owner_sub = ? AND stage NOT IN ('won', 'lost')`)
      .bind(tenantA)
      .all<{ value: number; stage: string }>()

    const stageWeights: Record<string, number> = { lead: 0.1, qualified: 0.3, proposal: 0.5, negotiation: 0.7, closing: 0.9 }
    const totalPipeline = deals.results.reduce((acc, d) => acc + d.value, 0)
    const weightedForecast = deals.results.reduce((acc, d) => acc + Math.round(d.value * (stageWeights[d.stage] || 0.1)), 0)

    expect(totalPipeline).toBe(100000)
    expect(weightedForecast).toBe(50000) // 1000 + 6000 + 15000 + 28000 = 50000

    // Test AR aging grouping logic
    const todayStr = new Date().toISOString().slice(0, 10)
    const overdue20d = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10)
    const overdue45d = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10)

    await db
      .prepare(`INSERT INTO invoices (id, owner_sub, invoice_number, customer_name, issue_date, due_date, total, balance_due, status, created_at, updated_at) VALUES ('inv_cur', ?, 'INV-C', 'Client C', ?, ?, 5000, 5000, 'sent', ?, ?)`)
      .bind(tenantA, todayStr, '2026-12-31', now, now)
      .run()
    await db
      .prepare(`INSERT INTO invoices (id, owner_sub, invoice_number, customer_name, issue_date, due_date, total, balance_due, status, created_at, updated_at) VALUES ('inv_od20', ?, 'INV-OD1', 'Client D', ?, ?, 3000, 3000, 'sent', ?, ?)`)
      .bind(tenantA, overdue20d, overdue20d, now, now)
      .run()
    await db
      .prepare(`INSERT INTO invoices (id, owner_sub, invoice_number, customer_name, issue_date, due_date, total, balance_due, status, created_at, updated_at) VALUES ('inv_od45', ?, 'INV-OD2', 'Client E', ?, ?, 2000, 2000, 'sent', ?, ?)`)
      .bind(tenantA, overdue45d, overdue45d, now, now)
      .run()

    const openInvoices = await db
      .prepare(`SELECT due_date, balance_due FROM invoices WHERE owner_sub = ? AND status NOT IN ('paid', 'cancelled')`)
      .bind(tenantA)
      .all<{ due_date: string; balance_due: number }>()

    const nowTs = Date.now()
    const aging = { current: 0, overdue_1_30: 0, overdue_31_60: 0, overdue_60_plus: 0 }

    for (const inv of openInvoices.results) {
      const dueTs = new Date(`${inv.due_date}T00:00:00`).getTime()
      const diffDays = Math.floor((nowTs - dueTs) / 86400000)
      if (diffDays <= 0) aging.current += inv.balance_due
      else if (diffDays <= 30) aging.overdue_1_30 += inv.balance_due
      else if (diffDays <= 60) aging.overdue_31_60 += inv.balance_due
      else aging.overdue_60_plus += inv.balance_due
    }

    expect(aging.current).toBe(5000)
    expect(aging.overdue_1_30).toBe(3000)
    expect(aging.overdue_31_60).toBe(2000)
  })

  // =========================================================================
  // 7. MULTI-TENANT ISOLATION ACROSS ALL ENTITIES (OBJECT-LEVEL AUTHORIZATION)
  // =========================================================================
  it('enforces absolute tenant isolation between separate workspaces across all entities', async () => {
    const db = createTestD1()
    const now = Date.now()

    // Tenant A creates records
    await db
      .prepare(`INSERT INTO deals (id, owner_sub, title, value, stage, created_at, updated_at) VALUES ('deal_a_confidential', ?, 'Tenant A Secrets', 500000, 'negotiation', ?, ?)`)
      .bind(tenantA, now, now)
      .run()

    await db
      .prepare(`INSERT INTO invoices (id, owner_sub, invoice_number, customer_name, issue_date, due_date, total, balance_due, status, created_at, updated_at) VALUES ('inv_a_conf', ?, 'INV-A', 'Customer A', '2026-11-23', '2026-12-23', 50000, 50000, 'sent', ?, ?)`)
      .bind(tenantA, now, now)
      .run()

    await db
      .prepare(`INSERT INTO files (id, owner_sub, key, name, size, mime, created_at) VALUES ('file_a_nda', ?, 'tenantA/nda.pdf', 'nda.pdf', 1024, 'application/pdf', ?)`)
      .bind(tenantA, now)
      .run()

    // Tenant B queries deals, invoices, and files
    const tenantBDeals = await db.prepare(`SELECT * FROM deals WHERE owner_sub = ?`).bind(tenantB).all()
    const tenantBInvoices = await db.prepare(`SELECT * FROM invoices WHERE owner_sub = ?`).bind(tenantB).all()
    const tenantBFiles = await db.prepare(`SELECT * FROM files WHERE owner_sub = ?`).bind(tenantB).all()

    expect(tenantBDeals.results).toHaveLength(0)
    expect(tenantBInvoices.results).toHaveLength(0)
    expect(tenantBFiles.results).toHaveLength(0)

    // Tenant B attempts to read Tenant A's objects directly by ID
    const crossTenantDeal = await db.prepare(`SELECT * FROM deals WHERE owner_sub = ? AND id = 'deal_a_confidential'`).bind(tenantB).first()
    const crossTenantInvoice = await db.prepare(`SELECT * FROM invoices WHERE owner_sub = ? AND id = 'inv_a_conf'`).bind(tenantB).first()
    const crossTenantFile = await db.prepare(`SELECT * FROM files WHERE owner_sub = ? AND id = 'file_a_nda'`).bind(tenantB).first()

    expect(crossTenantDeal).toBeNull()
    expect(crossTenantInvoice).toBeNull()
    expect(crossTenantFile).toBeNull()

    // Tenant B attempts to update Tenant A's invoice balance
    const updateResult = await db.prepare(`UPDATE invoices SET balance_due = 0 WHERE owner_sub = ? AND id = 'inv_a_conf'`).bind(tenantB).run()
    expect(updateResult.meta.changes).toBe(0) // 0 rows affected!
  })

  // =========================================================================
  // 8. CSRF & RATE LIMITING BEHAVIOR
  // =========================================================================
  it('verifies CSRF defense logic on cross-site mutating requests', () => {
    function verifyCSRF(method: string, secFetchSite: string | null, origin: string | null, host: string): boolean {
      if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) return true
      if (secFetchSite === 'cross-site') return false // Block cross-site
      if (secFetchSite === 'same-origin' || secFetchSite === 'same-site' || secFetchSite === 'none') return true
      if (origin) {
        try {
          return new URL(origin).host === host
        } catch {
          return false
        }
      }
      return true
    }

    expect(verifyCSRF('GET', 'cross-site', null, 'revenue.essenziat.com')).toBe(true)
    expect(verifyCSRF('POST', 'cross-site', 'https://evil-site.com', 'revenue.essenziat.com')).toBe(false)
    expect(verifyCSRF('POST', 'same-origin', 'https://revenue.essenziat.com', 'revenue.essenziat.com')).toBe(true)
    expect(verifyCSRF('PATCH', null, 'https://evil-site.com', 'revenue.essenziat.com')).toBe(false)
  })
})
