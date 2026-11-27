import { Hono } from 'hono'
import { privateJson } from '../auth'
import {
  INVOICE_SELECT,
  createNotification,
  id,
  logAudit,
  mapInvoice,
  mapInvoiceItem,
  mapPayment,
  mapProduct,
  mapProposal,
  mapQuotation,
  mapQuotationItem,
  mapSalesOrder,
  mapSalesOrderItem,
  now,
} from '../db'
import type { AppContext } from '../env'
import type { PaymentMethod } from '@shared/types'

export const salesOps = new Hono<AppContext>()

// ==========================================
// 1. PRODUCTS & SERVICES CATALOG
// ==========================================
salesOps.get('/products', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const category = c.req.query('category')

  const where = ['owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push('(name LIKE ? OR sku LIKE ? OR description LIKE ?)')
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like)
  }
  if (category && category !== 'all') {
    where.push('category = ?')
    binds.push(category)
  }

  const rows = await db
    .prepare(`SELECT * FROM products WHERE ${where.join(' AND ')} ORDER BY name ASC`)
    .bind(...binds)
    .all()

  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapProduct) })
})

salesOps.post('/products', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    name: string
    sku?: string
    category?: string
    description?: string
    price: number
    taxRate?: number
  }>()

  const name = input.name?.trim().slice(0, 100)
  if (!name) return c.json({ error: 'Product name is required' }, 400)

  const prodId = id()
  await db
    .prepare(
      `INSERT INTO products (id, owner_sub, name, sku, category, description, price, tax_rate, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    )
    .bind(
      prodId,
      owner,
      name,
      input.sku ? input.sku.trim().slice(0, 50) : null,
      input.category ? input.category.trim().slice(0, 50) : 'General',
      input.description ? input.description.trim().slice(0, 500) : null,
      Math.max(0, Math.round(Number(input.price || 0))),
      Math.max(0, Number(input.taxRate || 0)),
      now(),
    )
    .run()

  await logAudit(db, owner, 'CREATE_PRODUCT', 'product', prodId, { name })
  const row = await db.prepare(`SELECT * FROM products WHERE owner_sub = ? AND id = ?`).bind(owner, prodId).first()
  return privateJson(c, { product: mapProduct(row as Record<string, unknown>) }, 201)
})

salesOps.delete('/products/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const prodId = c.req.param('id')
  await db.prepare(`DELETE FROM products WHERE owner_sub = ? AND id = ?`).bind(owner, prodId).run()
  await logAudit(db, owner, 'DELETE_PRODUCT', 'product', prodId)
  return c.body(null, 204)
})

// ==========================================
// 2. QUOTATIONS & LINE ITEMS
// ==========================================
salesOps.get('/quotations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const status = c.req.query('status')

  const where = ['owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push('(quote_number LIKE ? OR customer_name LIKE ?)')
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like)
  }
  if (status && status !== 'all') {
    where.push('status = ?')
    binds.push(status)
  }

  const rows = await db
    .prepare(`SELECT * FROM quotations WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 100`)
    .bind(...binds)
    .all()

  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map((r) => mapQuotation(r)) })
})

salesOps.get('/quotations/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const quoteId = c.req.param('id')

  const [quoteRes, itemsRes] = await db.batch([
    db.prepare(`SELECT * FROM quotations WHERE owner_sub = ? AND id = ?`).bind(owner, quoteId),
    db.prepare(`SELECT * FROM quotation_items WHERE quotation_id = ?`).bind(quoteId),
  ])

  const quote = quoteRes.results[0]
  if (!quote) return c.json({ error: 'Quotation not found' }, 404)

  const items = (itemsRes.results as Record<string, unknown>[]).map(mapQuotationItem)
  return privateJson(c, { quotation: mapQuotation(quote as Record<string, unknown>, items) })
})

salesOps.post('/quotations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    customerId?: string
    customerName: string
    customerEmail?: string
    dealId?: string
    subtotal?: number
    discountAmount?: number
    taxAmount?: number
    validUntil?: string
    terms?: string
    notes?: string
    status?: string
    items?: Array<{ productId?: string; description: string; quantity: number; unitPrice: number }>
  }>()

  const customerName = input.customerName?.trim().slice(0, 100)
  if (!customerName) return c.json({ error: 'Customer name is required' }, 400)

  const quoteId = id()
  const quoteNumber = `QT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`
  const currentTime = now()

  let subtotal = 0
  const statementBatch: D1PreparedStatement[] = []

  // Process line items if provided
  if (input.items && Array.isArray(input.items) && input.items.length > 0) {
    for (const item of input.items) {
      const itemId = id()
      const qty = Math.max(1, Number(item.quantity || 1))
      const unit = Math.max(0, Number(item.unitPrice || 0))
      const lineTotal = qty * unit
      subtotal += lineTotal

      statementBatch.push(
        db
          .prepare(
            `INSERT INTO quotation_items (id, quotation_id, product_id, description, quantity, unit_price, total)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(itemId, quoteId, item.productId || null, item.description.trim().slice(0, 200), qty, unit, lineTotal),
      )
    }
  } else {
    subtotal = Math.max(0, Math.round(Number(input.subtotal || 0)))
  }

  const discount = Math.max(0, Math.round(Number(input.discountAmount || 0)))
  const tax = Math.max(0, Math.round(Number(input.taxAmount || 0)))
  const total = Math.max(0, subtotal - discount + tax)

  statementBatch.unshift(
    db
      .prepare(
        `INSERT INTO quotations (
          id, owner_sub, quote_number, customer_id, customer_name, customer_email, deal_id,
          subtotal, discount_amount, tax_amount, total, status, valid_until, terms, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        quoteId,
        owner,
        quoteNumber,
        input.customerId || null,
        customerName,
        input.customerEmail?.trim().slice(0, 120) || null,
        input.dealId || null,
        subtotal,
        discount,
        tax,
        total,
        input.status || 'draft',
        input.validUntil || null,
        input.terms || 'Net 30. Validity 15 business days.',
        input.notes || null,
        currentTime,
        currentTime,
      ),
  )

  await db.batch(statementBatch)
  await logAudit(db, owner, 'CREATE_QUOTATION', 'quotation', quoteId, { quoteNumber, customerName, total })

  const row = await db.prepare(`SELECT * FROM quotations WHERE owner_sub = ? AND id = ?`).bind(owner, quoteId).first()
  return privateJson(c, { quotation: mapQuotation(row as Record<string, unknown>) }, 201)
})

salesOps.patch('/quotations/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const quoteId = c.req.param('id')
  const input = await c.req.json<{ status?: string; notes?: string; validUntil?: string }>()

  await db
    .prepare(
      `UPDATE quotations SET
        status = COALESCE(?, status),
        notes = COALESCE(?, notes),
        valid_until = COALESCE(?, valid_until),
        updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(input.status ?? null, input.notes ?? null, input.validUntil ?? null, now(), owner, quoteId)
    .run()

  const row = await db.prepare(`SELECT * FROM quotations WHERE owner_sub = ? AND id = ?`).bind(owner, quoteId).first()
  return privateJson(c, { quotation: mapQuotation(row as Record<string, unknown>) })
})

// ==========================================
// 3. PROPOSALS
// ==========================================
salesOps.get('/proposals', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const rows = await db.prepare(`SELECT * FROM proposals WHERE owner_sub = ? ORDER BY created_at DESC LIMIT 100`).bind(owner).all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map(mapProposal) })
})

salesOps.post('/proposals', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    title: string
    dealId?: string
    customerId?: string
    customerName: string
    scopeOfWork?: string
    pricingTotal?: number
    validUntil?: string
    terms?: string
  }>()

  const title = input.title?.trim().slice(0, 120)
  const customerName = input.customerName?.trim().slice(0, 100)
  if (!title || !customerName) return c.json({ error: 'Title and customer name are required' }, 400)

  const propId = id()
  const currentTime = now()
  await db
    .prepare(
      `INSERT INTO proposals (
        id, owner_sub, title, deal_id, customer_id, customer_name, scope_of_work,
        pricing_total, status, valid_until, terms, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
    )
    .bind(
      propId,
      owner,
      title,
      input.dealId || null,
      input.customerId || null,
      customerName,
      input.scopeOfWork || null,
      Math.max(0, Math.round(Number(input.pricingTotal || 0))),
      input.validUntil || null,
      input.terms || null,
      currentTime,
      currentTime,
    )
    .run()

  await logAudit(db, owner, 'CREATE_PROPOSAL', 'proposal', propId, { title, customerName })
  const row = await db.prepare(`SELECT * FROM proposals WHERE owner_sub = ? AND id = ?`).bind(owner, propId).first()
  return privateJson(c, { proposal: mapProposal(row as Record<string, unknown>) }, 201)
})

// ==========================================
// 4. SALES ORDERS
// ==========================================
salesOps.get('/sales-orders', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const rows = await db.prepare(`SELECT * FROM sales_orders WHERE owner_sub = ? ORDER BY created_at DESC LIMIT 100`).bind(owner).all()
  return privateJson(c, { items: (rows.results as Record<string, unknown>[]).map((r) => mapSalesOrder(r)) })
})

salesOps.get('/sales-orders/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const orderId = c.req.param('id')
  const [orderRes, itemsRes] = await db.batch([
    db.prepare(`SELECT * FROM sales_orders WHERE owner_sub = ? AND id = ?`).bind(owner, orderId),
    db.prepare(`SELECT * FROM sales_order_items WHERE sales_order_id = ?`).bind(orderId),
  ])
  const order = orderRes.results[0]
  if (!order) return c.json({ error: 'Sales order not found' }, 404)
  const items = (itemsRes.results as Record<string, unknown>[]).map(mapSalesOrderItem)
  return privateJson(c, { order: mapSalesOrder(order as Record<string, unknown>, items) })
})

salesOps.post('/sales-orders', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    customerName: string
    quotationId?: string
    dealId?: string
    total?: number
    status?: string
    paymentStatus?: string
    deliveryNotes?: string
    items?: Array<{ productId?: string; description: string; quantity: number; unitPrice: number }>
  }>()

  const customerName = input.customerName?.trim().slice(0, 100)
  if (!customerName) return c.json({ error: 'Customer name is required' }, 400)

  const orderId = id()
  const orderNumber = `SO-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`
  const currentTime = now()
  const total = Math.max(0, Math.round(Number(input.total || 0)))

  const statementBatch: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO sales_orders (
          id, owner_sub, order_number, customer_name, quotation_id, deal_id, total, status, payment_status, delivery_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        orderId,
        owner,
        orderNumber,
        customerName,
        input.quotationId || null,
        input.dealId || null,
        total,
        input.status || 'confirmed',
        input.paymentStatus || 'unpaid',
        input.deliveryNotes || null,
        currentTime,
        currentTime,
      ),
  ]

  if (input.items && Array.isArray(input.items)) {
    for (const item of input.items) {
      const itemId = id()
      const qty = Math.max(1, Number(item.quantity || 1))
      const unit = Math.max(0, Number(item.unitPrice || 0))
      statementBatch.push(
        db
          .prepare(
            `INSERT INTO sales_order_items (id, sales_order_id, product_id, description, quantity, unit_price, total)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(itemId, orderId, item.productId || null, item.description.trim().slice(0, 200), qty, unit, qty * unit),
      )
    }
  }

  // If created from quotation, mark quotation as accepted
  if (input.quotationId) {
    statementBatch.push(
      db.prepare(`UPDATE quotations SET status = 'accepted', updated_at = ? WHERE owner_sub = ? AND id = ?`).bind(currentTime, owner, input.quotationId),
    )
  }

  await db.batch(statementBatch)
  await logAudit(db, owner, 'CREATE_SALES_ORDER', 'sales_order', orderId, { orderNumber, customerName, total })
  await createNotification(
    db,
    owner,
    'Sales Order Created',
    `Sales Order ${orderNumber} created for ${customerName} ($${total.toLocaleString()}).`,
    'success',
    `/sales-orders`,
  )

  const row = await db.prepare(`SELECT * FROM sales_orders WHERE owner_sub = ? AND id = ?`).bind(owner, orderId).first()
  return privateJson(c, { order: mapSalesOrder(row as Record<string, unknown>) }, 201)
})

// ==========================================
// 5. INVOICES (COMPLETE INVOICING MODULE)
// ==========================================
salesOps.get('/invoices', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const status = c.req.query('status')
  const page = Math.max(0, Number(c.req.query('page') ?? 0))
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query('pageSize') ?? 25)))

  const where = ['inv.owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push('(inv.invoice_number LIKE ? OR inv.customer_name LIKE ? OR inv.customer_email LIKE ?)')
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like)
  }
  if (status && status !== 'all') {
    where.push('inv.status = ?')
    binds.push(status)
  }

  const clause = where.join(' AND ')
  const [rows, count] = await db.batch([
    db.prepare(`${INVOICE_SELECT} WHERE ${clause} ORDER BY inv.created_at DESC LIMIT ? OFFSET ?`).bind(...binds, pageSize, page * pageSize),
    db.prepare(`SELECT COUNT(*) AS n FROM invoices inv WHERE ${clause}`).bind(...binds),
  ])

  return privateJson(c, {
    items: (rows.results as Record<string, unknown>[]).map((r) => mapInvoice(r)),
    total: Number((count.results[0] as { n: number }).n),
    page,
    pageSize,
  })
})

salesOps.get('/invoices/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const invId = c.req.param('id')

  const [invRes, itemsRes, paymentsRes] = await db.batch([
    db.prepare(`${INVOICE_SELECT} WHERE inv.owner_sub = ? AND inv.id = ?`).bind(owner, invId),
    db.prepare(`SELECT * FROM invoice_items WHERE invoice_id = ?`).bind(invId),
    db.prepare(`SELECT * FROM payments WHERE owner_sub = ? AND invoice_id = ? ORDER BY payment_date DESC`).bind(owner, invId),
  ])

  const inv = invRes.results[0]
  if (!inv) return c.json({ error: 'Invoice not found' }, 404)

  const items = (itemsRes.results as Record<string, unknown>[]).map(mapInvoiceItem)
  const payments = (paymentsRes.results as Record<string, unknown>[]).map(mapPayment)

  return privateJson(c, {
    invoice: mapInvoice(inv as Record<string, unknown>, items),
    payments,
  })
})

salesOps.post('/invoices', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    salesOrderId?: string
    quotationId?: string
    dealId?: string
    companyId?: string
    contactId?: string
    customerName: string
    customerEmail?: string
    billingAddress?: string
    subtotal?: number
    discountAmount?: number
    taxAmount?: number
    taxRate?: number
    issueDate?: string
    dueDate?: string
    paymentTerms?: string
    notes?: string
    currency?: string
    gstTreatment?: string
    gstin?: string
    items?: Array<{ productId?: string; description: string; quantity: number; unitPrice: number; taxRate?: number }>
  }>()

  const customerName = input.customerName?.trim().slice(0, 100)
  if (!customerName) return c.json({ error: 'Customer name is required' }, 400)

  const invId = id()
  const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`
  const currentTime = now()
  const todayStr = new Date().toISOString().slice(0, 10)
  const defaultDue = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)

  let subtotal = 0
  const statementBatch: D1PreparedStatement[] = []

  if (input.items && Array.isArray(input.items) && input.items.length > 0) {
    for (const item of input.items) {
      const itemId = id()
      const qty = Math.max(1, Number(item.quantity || 1))
      const unit = Math.max(0, Number(item.unitPrice || 0))
      const lineTax = Number(item.taxRate || 0)
      const lineTotal = qty * unit
      subtotal += lineTotal

      statementBatch.push(
        db
          .prepare(
            `INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit_price, tax_rate, amount)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(itemId, invId, item.productId || null, item.description.trim().slice(0, 200), qty, unit, lineTax, lineTotal),
      )
    }
  } else {
    subtotal = Math.max(0, Math.round(Number(input.subtotal || 0)))
  }

  const discount = Math.max(0, Math.round(Number(input.discountAmount || 0)))
  const tax = Math.max(0, Math.round(Number(input.taxAmount || 0)))
  const total = Math.max(0, subtotal - discount + tax)

  statementBatch.unshift(
    db
      .prepare(
        `INSERT INTO invoices (
          id, owner_sub, invoice_number, sales_order_id, quotation_id, deal_id, company_id, contact_id,
          customer_name, customer_email, billing_address, subtotal, discount_amount, tax_amount, tax_rate,
          total, amount_paid, balance_due, status, issue_date, due_date, payment_terms, notes, currency,
          gst_treatment, gstin, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'issued', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        invId,
        owner,
        invoiceNumber,
        input.salesOrderId || null,
        input.quotationId || null,
        input.dealId || null,
        input.companyId || null,
        input.contactId || null,
        customerName,
        input.customerEmail?.trim().slice(0, 120) || null,
        input.billingAddress?.trim().slice(0, 250) || null,
        subtotal,
        discount,
        tax,
        Number(input.taxRate || 0),
        total,
        total, // balance_due initially equals total
        input.issueDate || todayStr,
        input.dueDate || defaultDue,
        input.paymentTerms || 'Net 30',
        input.notes || null,
        input.currency || 'USD',
        input.gstTreatment || null,
        input.gstin || null,
        currentTime,
        currentTime,
      ),
  )

  await db.batch(statementBatch)
  await logAudit(db, owner, 'CREATE_INVOICE', 'invoice', invId, { invoiceNumber, customerName, total })
  await createNotification(
    db,
    owner,
    'Invoice Issued',
    `Invoice ${invoiceNumber} issued to ${customerName} for $${total.toLocaleString()}.`,
    'info',
    `/invoices/${invId}`,
  )

  const row = await db.prepare(`${INVOICE_SELECT} WHERE inv.owner_sub = ? AND inv.id = ?`).bind(owner, invId).first()
  return privateJson(c, { invoice: mapInvoice(row as Record<string, unknown>) }, 201)
})

salesOps.patch('/invoices/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const invId = c.req.param('id')
  const input = await c.req.json<{ status?: string; notes?: string; dueDate?: string }>()

  await db
    .prepare(
      `UPDATE invoices SET
        status = COALESCE(?, status),
        notes = COALESCE(?, notes),
        due_date = COALESCE(?, due_date),
        updated_at = ?
       WHERE owner_sub = ? AND id = ?`,
    )
    .bind(input.status ?? null, input.notes ?? null, input.dueDate ?? null, now(), owner, invId)
    .run()

  const row = await db.prepare(`${INVOICE_SELECT} WHERE inv.owner_sub = ? AND inv.id = ?`).bind(owner, invId).first()
  return privateJson(c, { invoice: mapInvoice(row as Record<string, unknown>) })
})

// ==========================================
// 6. PAYMENTS & RECEIPT RECORDING
// ==========================================
salesOps.get('/payments', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const q = (c.req.query('q') ?? '').trim()
  const page = Math.max(0, Number(c.req.query('page') ?? 0))
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query('pageSize') ?? 25)))

  const where = ['p.owner_sub = ?']
  const binds: unknown[] = [owner]

  if (q) {
    where.push('(p.payment_number LIKE ? OR p.customer_name LIKE ? OR p.reference_number LIKE ?)')
    const like = `%${q.replace(/[%_]/g, '')}%`
    binds.push(like, like, like)
  }

  const clause = where.join(' AND ')
  const [rows, count] = await db.batch([
    db
      .prepare(
        `SELECT p.*, inv.invoice_number
         FROM payments p
         LEFT JOIN invoices inv ON inv.id = p.invoice_id
         WHERE ${clause}
         ORDER BY p.payment_date DESC, p.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(...binds, pageSize, page * pageSize),
    db.prepare(`SELECT COUNT(*) AS n FROM payments p WHERE ${clause}`).bind(...binds),
  ])

  return privateJson(c, {
    items: (rows.results as Record<string, unknown>[]).map(mapPayment),
    total: Number((count.results[0] as { n: number }).n),
    page,
    pageSize,
  })
})

salesOps.post('/payments', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{
    invoiceId: string
    amount: number
    paymentMethod: PaymentMethod
    referenceNumber?: string
    paymentDate?: string
    notes?: string
  }>()

  if (!input.invoiceId) return c.json({ error: 'Invoice ID is required' }, 400)
  const paymentAmount = Math.max(1, Math.round(Number(input.amount || 0)))
  if (paymentAmount <= 0) return c.json({ error: 'Payment amount must be greater than zero' }, 400)

  // Verify invoice exists and belongs to owner
  const inv = await db
    .prepare(`SELECT * FROM invoices WHERE owner_sub = ? AND id = ?`)
    .bind(owner, input.invoiceId)
    .first<Record<string, unknown>>()

  if (!inv) return c.json({ error: 'Invoice not found' }, 404)

  const paymentId = id()
  const paymentNumber = `PAY-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`
  const currentTime = now()
  const paymentDate = input.paymentDate || new Date().toISOString().slice(0, 10)

  const currentPaid = Number(inv.amount_paid || 0)
  const total = Number(inv.total || 0)
  const newAmountPaid = currentPaid + paymentAmount
  const newBalanceDue = Math.max(0, total - newAmountPaid)
  const newStatus = newBalanceDue <= 0 ? 'paid' : 'partially_paid'

  const statements: D1PreparedStatement[] = [
    // 1. Record payment
    db
      .prepare(
        `INSERT INTO payments (
          id, owner_sub, payment_number, invoice_id, company_id, contact_id, customer_name,
          amount, payment_method, reference_number, payment_date, status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)`,
      )
      .bind(
        paymentId,
        owner,
        paymentNumber,
        input.invoiceId,
        inv.company_id || null,
        inv.contact_id || null,
        inv.customer_name as string,
        paymentAmount,
        input.paymentMethod || 'bank_transfer',
        input.referenceNumber?.trim().slice(0, 80) || null,
        paymentDate,
        input.notes?.trim().slice(0, 500) || null,
        currentTime,
        currentTime,
      ),
    // 2. Update invoice balance and status
    db
      .prepare(
        `UPDATE invoices SET
          amount_paid = ?,
          balance_due = ?,
          status = ?,
          updated_at = ?
         WHERE owner_sub = ? AND id = ?`,
      )
      .bind(newAmountPaid, newBalanceDue, newStatus, currentTime, owner, input.invoiceId),
    // 3. Log activity on contact / deal
    db
      .prepare(
        `INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, company_id, created_at)
         VALUES (?, ?, 'payment', ?, ?, ?, ?, ?)`,
      )
      .bind(
        id(),
        owner,
        `Payment of $${paymentAmount.toLocaleString()} recorded for Invoice ${inv.invoice_number} (${newStatus.toUpperCase()})`,
        (inv.contact_id as string | null) || null,
        (inv.deal_id as string | null) || null,
        (inv.company_id as string | null) || null,
        currentTime,
      ),
  ]

  // If order is linked to this invoice, update order payment status
  if (inv.sales_order_id) {
    const orderPaymentStatus = newStatus === 'paid' ? 'paid' : 'partial'
    statements.push(
      db
        .prepare(`UPDATE sales_orders SET payment_status = ?, updated_at = ? WHERE owner_sub = ? AND id = ?`)
        .bind(orderPaymentStatus, currentTime, owner, inv.sales_order_id),
    )
  }

  await db.batch(statements)
  await logAudit(db, owner, 'RECORD_PAYMENT', 'payment', paymentId, {
    paymentNumber,
    invoiceId: input.invoiceId,
    amount: paymentAmount,
    balanceDue: newBalanceDue,
  })

  await createNotification(
    db,
    owner,
    'Payment Received 💰',
    `Payment of $${paymentAmount.toLocaleString()} recorded for ${inv.customer_name} (Invoice ${inv.invoice_number}).`,
    'success',
    `/invoices/${input.invoiceId}`,
  )

  const paymentRow = await db.prepare(`SELECT * FROM payments WHERE owner_sub = ? AND id = ?`).bind(owner, paymentId).first()
  return privateJson(c, { payment: mapPayment(paymentRow as Record<string, unknown>) }, 201)
})
