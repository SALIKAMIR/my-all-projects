import type { MiddlewareHandler } from 'hono'
import type { AppContext } from './env'
import type { Invoice, InvoiceItem, Payment, QuotationItem, SalesOrderItem } from '@shared/types'

// Versioned D1 Migrations
export const MIGRATIONS: { name: string; sqls: string[] }[] = [
  {
    name: '0001_initial_schema',
    sqls: [
      `CREATE TABLE IF NOT EXISTS workspaces (
        owner_sub TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        seeded_at INTEGER,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS companies (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        name TEXT NOT NULL,
        domain TEXT,
        industry TEXT,
        size TEXT,
        annual_revenue INTEGER,
        phone TEXT,
        email TEXT,
        address TEXT,
        city TEXT,
        country TEXT,
        location TEXT,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        hue INTEGER NOT NULL DEFAULT 220,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies(owner_sub, name)`,
      `CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        company_id TEXT,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL DEFAULT '',
        email TEXT,
        phone TEXT,
        title TEXT,
        status TEXT NOT NULL DEFAULT 'lead',
        avatar_key TEXT,
        hue INTEGER NOT NULL DEFAULT 220,
        last_activity_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_contacts_owner ON contacts(owner_sub, last_activity_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(owner_sub, company_id)`,
      `CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL DEFAULT '',
        email TEXT,
        phone TEXT,
        company TEXT,
        title TEXT,
        source TEXT NOT NULL DEFAULT 'Website',
        status TEXT NOT NULL DEFAULT 'new',
        priority TEXT NOT NULL DEFAULT 'medium',
        assigned_to TEXT,
        value INTEGER NOT NULL DEFAULT 0,
        industry TEXT,
        location TEXT,
        website TEXT,
        notes TEXT,
        converted_at INTEGER,
        converted_contact_id TEXT,
        converted_company_id TEXT,
        converted_deal_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner_sub, status, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS pipelines (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        name TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS pipeline_stages (
        id TEXT PRIMARY KEY,
        pipeline_id TEXT NOT NULL,
        name TEXT NOT NULL,
        probability INTEGER NOT NULL DEFAULT 10,
        position INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS deals (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        title TEXT NOT NULL,
        company_id TEXT,
        contact_id TEXT,
        pipeline_id TEXT,
        value INTEGER NOT NULL DEFAULT 0,
        stage TEXT NOT NULL DEFAULT 'lead',
        position REAL NOT NULL DEFAULT 0,
        close_date TEXT,
        lost_reason TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_deals_owner ON deals(owner_sub, stage, position)`,
      `CREATE TABLE IF NOT EXISTS deal_stage_history (
        id TEXT PRIMARY KEY,
        deal_id TEXT NOT NULL,
        owner_sub TEXT NOT NULL,
        from_stage TEXT,
        to_stage TEXT NOT NULL,
        changed_at INTEGER NOT NULL,
        reason TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_deal_stage_history ON deal_stage_history(owner_sub, deal_id, changed_at DESC)`,
      `CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        type TEXT NOT NULL DEFAULT 'task',
        priority TEXT NOT NULL DEFAULT 'medium',
        due_at INTEGER,
        done_at INTEGER,
        contact_id TEXT,
        deal_id TEXT,
        lead_id TEXT,
        assigned_to TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_owner ON tasks(owner_sub, done_at, due_at)`,
      `CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        kind TEXT NOT NULL,
        body TEXT NOT NULL,
        contact_id TEXT,
        deal_id TEXT,
        company_id TEXT,
        lead_id TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_activities_owner ON activities(owner_sub, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        name TEXT NOT NULL,
        sku TEXT,
        category TEXT,
        description TEXT,
        price INTEGER NOT NULL DEFAULT 0,
        tax_rate REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_products_owner ON products(owner_sub, name)`,
      `CREATE TABLE IF NOT EXISTS quotations (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        quote_number TEXT NOT NULL,
        customer_id TEXT,
        customer_name TEXT NOT NULL,
        customer_email TEXT,
        deal_id TEXT,
        subtotal INTEGER NOT NULL DEFAULT 0,
        discount_amount INTEGER NOT NULL DEFAULT 0,
        tax_amount INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft',
        valid_until TEXT,
        terms TEXT,
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_quotations_owner ON quotations(owner_sub, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS quotation_items (
        id TEXT PRIMARY KEY,
        quotation_id TEXT NOT NULL,
        product_id TEXT,
        description TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE INDEX IF NOT EXISTS idx_quotation_items_quote ON quotation_items(quotation_id)`,
      `CREATE TABLE IF NOT EXISTS proposals (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        title TEXT NOT NULL,
        deal_id TEXT,
        customer_id TEXT,
        customer_name TEXT NOT NULL,
        scope_of_work TEXT,
        pricing_total INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft',
        valid_until TEXT,
        terms TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sales_orders (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        order_number TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        quotation_id TEXT,
        deal_id TEXT,
        total INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        payment_status TEXT NOT NULL DEFAULT 'unpaid',
        delivery_notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sales_orders_owner ON sales_orders(owner_sub, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS team_members (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'sales_rep',
        department TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sales_targets (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        team_member_id TEXT,
        period TEXT NOT NULL,
        target_amount INTEGER NOT NULL DEFAULT 0,
        won_amount INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS automation_rules (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        name TEXT NOT NULL,
        trigger_event TEXT NOT NULL,
        action_type TEXT NOT NULL,
        config TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS automation_logs (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        rule_name TEXT NOT NULL,
        status TEXT NOT NULL,
        message TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'info',
        link TEXT,
        read_at INTEGER,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notifications_owner ON notifications(owner_sub, read_at, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        actor_email TEXT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        details TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_audit_logs_owner ON audit_logs(owner_sub, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        key TEXT NOT NULL,
        name TEXT NOT NULL,
        size INTEGER NOT NULL,
        mime TEXT NOT NULL,
        contact_id TEXT,
        deal_id TEXT,
        company_id TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_sub, created_at DESC)`,
    ],
  },
  {
    name: '0002_invoices_and_payments',
    sqls: [
      `CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        invoice_number TEXT NOT NULL,
        sales_order_id TEXT,
        quotation_id TEXT,
        deal_id TEXT,
        company_id TEXT,
        contact_id TEXT,
        customer_name TEXT NOT NULL,
        customer_email TEXT,
        billing_address TEXT,
        subtotal INTEGER NOT NULL DEFAULT 0,
        discount_amount INTEGER NOT NULL DEFAULT 0,
        tax_amount INTEGER NOT NULL DEFAULT 0,
        tax_rate REAL NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0,
        amount_paid INTEGER NOT NULL DEFAULT 0,
        balance_due INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft',
        issue_date TEXT NOT NULL,
        due_date TEXT NOT NULL,
        payment_terms TEXT DEFAULT 'Net 30',
        notes TEXT,
        currency TEXT NOT NULL DEFAULT 'USD',
        gst_treatment TEXT,
        gstin TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_owner_number ON invoices(owner_sub, invoice_number)`,
      `CREATE INDEX IF NOT EXISTS idx_invoices_owner_status ON invoices(owner_sub, status, due_date)`,
      `CREATE INDEX IF NOT EXISTS idx_invoices_deal ON invoices(owner_sub, deal_id)`,
      `CREATE INDEX IF NOT EXISTS idx_invoices_company ON invoices(owner_sub, company_id)`,
      `CREATE TABLE IF NOT EXISTS invoice_items (
        id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        product_id TEXT,
        description TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price INTEGER NOT NULL DEFAULT 0,
        tax_rate REAL NOT NULL DEFAULT 0,
        amount INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id)`,
      `CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        owner_sub TEXT NOT NULL,
        payment_number TEXT NOT NULL,
        invoice_id TEXT NOT NULL,
        company_id TEXT,
        contact_id TEXT,
        customer_name TEXT NOT NULL,
        amount INTEGER NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
        reference_number TEXT,
        payment_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'completed',
        notes TEXT,
        receipt_url TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_owner_number ON payments(owner_sub, payment_number)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_owner_date ON payments(owner_sub, payment_date DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id)`,
      `CREATE TABLE IF NOT EXISTS sales_order_items (
        id TEXT PRIMARY KEY,
        sales_order_id TEXT NOT NULL,
        product_id TEXT,
        description TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sales_order_items_order ON sales_order_items(sales_order_id)`,
    ],
  },
  {
    name: '0003_indexes_and_integrity',
    sqls: [
      `CREATE INDEX IF NOT EXISTS idx_leads_owner_email ON leads(owner_sub, email)`,
      `CREATE INDEX IF NOT EXISTS idx_contacts_owner_email ON contacts(owner_sub, email)`,
      `CREATE INDEX IF NOT EXISTS idx_companies_owner_domain ON companies(owner_sub, domain)`,
      `CREATE INDEX IF NOT EXISTS idx_deals_owner_close_date ON deals(owner_sub, close_date)`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_owner_due ON tasks(owner_sub, due_at)`,
      `CREATE INDEX IF NOT EXISTS idx_activities_owner_deal ON activities(owner_sub, deal_id)`,
      `CREATE INDEX IF NOT EXISTS idx_activities_owner_contact ON activities(owner_sub, contact_id)`,
      `CREATE INDEX IF NOT EXISTS idx_activities_owner_company ON activities(owner_sub, company_id)`,
      `CREATE INDEX IF NOT EXISTS idx_activities_owner_lead ON activities(owner_sub, lead_id)`,
    ],
  },
]

const readyByDb = new WeakMap<object, Promise<void>>()

export async function ensureSchema(db: D1Database): Promise<void> {
  const existing = readyByDb.get(db)
  if (existing) return existing

  const promise = (async () => {
    // 1. Ensure migrations table exists
    await db.prepare(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)`).run()

    // 2. Query applied migrations
    const appliedRows = await db.prepare(`SELECT name FROM _migrations`).all<{ name: string }>()
    const applied = new Set((appliedRows.results || []).map((r) => r.name))

    // 3. Apply pending migrations sequentially
    for (const migration of MIGRATIONS) {
      if (!applied.has(migration.name)) {
        await db.batch(migration.sqls.map((sql) => db.prepare(sql)))
        await db.prepare(`INSERT INTO _migrations (name, applied_at) VALUES (?, ?)`).bind(migration.name, Date.now()).run()
      }
    }
  })().catch((err) => {
    readyByDb.delete(db)
    throw err
  })

  readyByDb.set(db, promise)
  return promise
}

export const requireDb: MiddlewareHandler<AppContext> = async (c, next) => {
  const db = c.env.DB
  if (!db) {
    return c.json(
      { error: 'database_missing', message: 'No database is attached yet. Add D1 storage named DB and redeploy.' },
      503,
    )
  }
  await ensureSchema(db)
  c.set('db', db)
  await next()
}

export const id = () => crypto.randomUUID()
export const now = () => Date.now()

export function hueFor(text: string): number {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

type Row = Record<string, unknown>

// Audit logger helper
export async function logAudit(
  db: D1Database,
  ownerSub: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
  actorEmail?: string,
) {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, owner_sub, actor_email, action, entity_type, entity_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id(), ownerSub, actorEmail || null, action, entityType, entityId, details ? JSON.stringify(details) : null, now())
      .run()
  } catch (err) {
    console.error('Audit log failure:', err)
  }
}

// Notification helper - FIX: Schema uses `body` column (NOT `message`)
export async function createNotification(
  db: D1Database,
  ownerSub: string,
  title: string,
  body: string,
  type = 'info',
  link?: string,
) {
  try {
    await db
      .prepare(
        `INSERT INTO notifications (id, owner_sub, title, body, type, link, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id(), ownerSub, title, body, type, link || null, now())
      .run()
  } catch (err) {
    console.error('Notification insertion failure:', err)
  }
}

export function mapCompany(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    domain: (r.domain as string | null) ?? null,
    industry: (r.industry as string | null) ?? null,
    size: (r.size as string | null) ?? null,
    annualRevenue: r.annual_revenue ? Number(r.annual_revenue) : null,
    phone: (r.phone as string | null) ?? null,
    email: (r.email as string | null) ?? null,
    address: (r.address as string | null) ?? null,
    city: (r.city as string | null) ?? null,
    country: (r.country as string | null) ?? null,
    location: (r.location as string | null) ?? null,
    description: (r.description as string | null) ?? null,
    status: (r.status as string) ?? 'active',
    hue: Number(r.hue ?? 220),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    ...(r.contact_count !== undefined ? { contactCount: Number(r.contact_count) } : {}),
    ...(r.deal_count !== undefined ? { dealCount: Number(r.deal_count) } : {}),
    ...(r.open_value !== undefined ? { openValue: Number(r.open_value ?? 0) } : {}),
  }
}

export function mapContact(r: Row) {
  return {
    id: r.id as string,
    companyId: (r.company_id as string | null) ?? null,
    companyName: (r.company_name as string | null) ?? null,
    firstName: r.first_name as string,
    lastName: (r.last_name as string) ?? '',
    email: (r.email as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    title: (r.title as string | null) ?? null,
    status: r.status as 'lead' | 'active' | 'customer' | 'churned',
    avatarKey: (r.avatar_key as string | null) ?? null,
    hue: Number(r.hue ?? 220),
    lastActivityAt: Number(r.last_activity_at),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapLead(r: Row) {
  return {
    id: r.id as string,
    firstName: r.first_name as string,
    lastName: (r.last_name as string) ?? '',
    email: (r.email as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    company: (r.company as string | null) ?? null,
    title: (r.title as string | null) ?? null,
    source: (r.source as string) ?? 'Website',
    status: (r.status as string) ?? 'new',
    priority: (r.priority as string) ?? 'medium',
    assignedTo: (r.assigned_to as string | null) ?? null,
    value: Number(r.value ?? 0),
    industry: (r.industry as string | null) ?? null,
    location: (r.location as string | null) ?? null,
    website: (r.website as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    convertedAt: r.converted_at ? Number(r.converted_at) : null,
    convertedContactId: (r.converted_contact_id as string | null) ?? null,
    convertedCompanyId: (r.converted_company_id as string | null) ?? null,
    convertedDealId: (r.converted_deal_id as string | null) ?? null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapDeal(r: Row) {
  return {
    id: r.id as string,
    title: r.title as string,
    companyId: (r.company_id as string | null) ?? null,
    companyName: (r.company_name as string | null) ?? null,
    contactId: (r.contact_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    contactHue: r.contact_hue === null || r.contact_hue === undefined ? null : Number(r.contact_hue),
    pipelineId: (r.pipeline_id as string | null) ?? null,
    value: Number(r.value ?? 0),
    stage: r.stage as 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost',
    position: Number(r.position ?? 0),
    closeDate: (r.close_date as string | null) ?? null,
    lostReason: (r.lost_reason as string | null) ?? null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapActivity(r: Row) {
  return {
    id: r.id as string,
    kind: r.kind as 'note' | 'call' | 'email' | 'meeting' | 'stage' | 'file' | 'created' | 'payment',
    body: r.body as string,
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    companyId: (r.company_id as string | null) ?? null,
    leadId: (r.lead_id as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    dealTitle: (r.deal_title as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export function mapTask(r: Row) {
  return {
    id: r.id as string,
    title: r.title as string,
    description: (r.description as string | null) ?? null,
    type: (r.type as string) ?? 'task',
    priority: (r.priority as string) ?? 'medium',
    dueAt: r.due_at === null || r.due_at === undefined ? null : Number(r.due_at),
    doneAt: r.done_at === null || r.done_at === undefined ? null : Number(r.done_at),
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    leadId: (r.lead_id as string | null) ?? null,
    assignedTo: (r.assigned_to as string | null) ?? null,
    contactName: (r.contact_name as string | null) ?? null,
    dealTitle: (r.deal_title as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export function mapProduct(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    sku: (r.sku as string | null) ?? null,
    category: (r.category as string | null) ?? null,
    description: (r.description as string | null) ?? null,
    price: Number(r.price ?? 0),
    taxRate: Number(r.tax_rate ?? 0),
    status: (r.status as string) ?? 'active',
    createdAt: Number(r.created_at),
  }
}

export function mapQuotation(r: Row, items?: QuotationItem[]) {
  return {
    id: r.id as string,
    quoteNumber: r.quote_number as string,
    customerId: (r.customer_id as string | null) ?? null,
    customerName: r.customer_name as string,
    customerEmail: (r.customer_email as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    subtotal: Number(r.subtotal ?? 0),
    discountAmount: Number(r.discount_amount ?? 0),
    taxAmount: Number(r.tax_amount ?? 0),
    total: Number(r.total ?? 0),
    status: (r.status as string) ?? 'draft',
    validUntil: (r.valid_until as string | null) ?? null,
    terms: (r.terms as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    items: items ?? [],
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapQuotationItem(r: Row): QuotationItem {
  return {
    id: r.id as string,
    quotationId: r.quotation_id as string,
    productId: (r.product_id as string | null) ?? null,
    description: r.description as string,
    quantity: Number(r.quantity ?? 1),
    unitPrice: Number(r.unit_price ?? 0),
    total: Number(r.total ?? 0),
  }
}

export function mapProposal(r: Row) {
  return {
    id: r.id as string,
    title: r.title as string,
    dealId: (r.deal_id as string | null) ?? null,
    customerId: (r.customer_id as string | null) ?? null,
    customerName: r.customer_name as string,
    scopeOfWork: (r.scope_of_work as string | null) ?? null,
    pricingTotal: Number(r.pricing_total ?? 0),
    status: (r.status as string) ?? 'draft',
    validUntil: (r.valid_until as string | null) ?? null,
    terms: (r.terms as string | null) ?? null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapSalesOrder(r: Row, items?: SalesOrderItem[]) {
  return {
    id: r.id as string,
    orderNumber: r.order_number as string,
    customerName: r.customer_name as string,
    quotationId: (r.quotation_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    total: Number(r.total ?? 0),
    status: (r.status as string) ?? 'pending',
    paymentStatus: (r.payment_status as string) ?? 'unpaid',
    deliveryNotes: (r.delivery_notes as string | null) ?? null,
    items: items ?? [],
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapSalesOrderItem(r: Row): SalesOrderItem {
  return {
    id: r.id as string,
    salesOrderId: r.sales_order_id as string,
    productId: (r.product_id as string | null) ?? null,
    description: r.description as string,
    quantity: Number(r.quantity ?? 1),
    unitPrice: Number(r.unit_price ?? 0),
    total: Number(r.total ?? 0),
  }
}

export function mapInvoice(r: Row, items?: InvoiceItem[]): Invoice {
  return {
    id: r.id as string,
    invoiceNumber: r.invoice_number as string,
    salesOrderId: (r.sales_order_id as string | null) ?? null,
    quotationId: (r.quotation_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    companyId: (r.company_id as string | null) ?? null,
    contactId: (r.contact_id as string | null) ?? null,
    customerName: r.customer_name as string,
    customerEmail: (r.customer_email as string | null) ?? null,
    billingAddress: (r.billing_address as string | null) ?? null,
    subtotal: Number(r.subtotal ?? 0),
    discountAmount: Number(r.discount_amount ?? 0),
    taxAmount: Number(r.tax_amount ?? 0),
    taxRate: Number(r.tax_rate ?? 0),
    total: Number(r.total ?? 0),
    amountPaid: Number(r.amount_paid ?? 0),
    balanceDue: Number(r.balance_due ?? 0),
    status: r.status as Invoice['status'],
    issueDate: r.issue_date as string,
    dueDate: r.due_date as string,
    paymentTerms: (r.payment_terms as string | null) ?? 'Net 30',
    notes: (r.notes as string | null) ?? null,
    currency: (r.currency as string) ?? 'USD',
    gstTreatment: (r.gst_treatment as string | null) ?? null,
    gstin: (r.gstin as string | null) ?? null,
    items: items ?? [],
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapInvoiceItem(r: Row): InvoiceItem {
  return {
    id: r.id as string,
    invoiceId: r.invoice_id as string,
    productId: (r.product_id as string | null) ?? null,
    description: r.description as string,
    quantity: Number(r.quantity ?? 1),
    unitPrice: Number(r.unit_price ?? 0),
    taxRate: Number(r.tax_rate ?? 0),
    amount: Number(r.amount ?? 0),
  }
}

export function mapPayment(r: Row): Payment {
  return {
    id: r.id as string,
    paymentNumber: r.payment_number as string,
    invoiceId: r.invoice_id as string,
    invoiceNumber: (r.invoice_number as string | null) ?? undefined,
    companyId: (r.company_id as string | null) ?? null,
    contactId: (r.contact_id as string | null) ?? null,
    customerName: r.customer_name as string,
    amount: Number(r.amount ?? 0),
    paymentMethod: r.payment_method as Payment['paymentMethod'],
    referenceNumber: (r.reference_number as string | null) ?? null,
    paymentDate: r.payment_date as string,
    status: r.status as Payment['status'],
    notes: (r.notes as string | null) ?? null,
    receiptUrl: (r.receipt_url as string | null) ?? null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapTeamMember(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    role: r.role as string,
    department: (r.department as string | null) ?? null,
    status: (r.status as string) ?? 'active',
    createdAt: Number(r.created_at),
  }
}

export function mapFile(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    size: Number(r.size),
    mime: r.mime as string,
    contactId: (r.contact_id as string | null) ?? null,
    dealId: (r.deal_id as string | null) ?? null,
    companyId: (r.company_id as string | null) ?? null,
    createdAt: Number(r.created_at),
  }
}

export const CONTACT_SELECT = `
  SELECT c.*, co.name AS company_name
  FROM contacts c LEFT JOIN companies co ON co.id = c.company_id AND co.owner_sub = c.owner_sub`

export const DEAL_SELECT = `
  SELECT d.*, co.name AS company_name,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    ct.hue AS contact_hue
  FROM deals d
  LEFT JOIN companies co ON co.id = d.company_id AND co.owner_sub = d.owner_sub
  LEFT JOIN contacts ct ON ct.id = d.contact_id AND ct.owner_sub = d.owner_sub`

export const ACTIVITY_SELECT = `
  SELECT a.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    d.title AS deal_title
  FROM activities a
  LEFT JOIN contacts ct ON ct.id = a.contact_id AND ct.owner_sub = a.owner_sub
  LEFT JOIN deals d ON d.id = a.deal_id AND d.owner_sub = a.owner_sub`

export const TASK_SELECT = `
  SELECT t.*,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    d.title AS deal_title
  FROM tasks t
  LEFT JOIN contacts ct ON ct.id = t.contact_id AND ct.owner_sub = t.owner_sub
  LEFT JOIN deals d ON d.id = t.deal_id AND d.owner_sub = t.owner_sub`

export const INVOICE_SELECT = `
  SELECT inv.*,
    co.name AS company_name,
    CASE WHEN ct.id IS NULL THEN NULL ELSE ct.first_name || ' ' || ct.last_name END AS contact_name,
    d.title AS deal_title
  FROM invoices inv
  LEFT JOIN companies co ON co.id = inv.company_id AND co.owner_sub = inv.owner_sub
  LEFT JOIN contacts ct ON ct.id = inv.contact_id AND ct.owner_sub = inv.owner_sub
  LEFT JOIN deals d ON d.id = inv.deal_id AND d.owner_sub = inv.owner_sub`
