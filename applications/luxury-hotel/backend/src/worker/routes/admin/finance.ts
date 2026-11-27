import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, money, notify, nowISO, one, reference, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const financeRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

financeRoutes.get('/folios', requireStaff(['finance']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const status = c.req.query('status') ?? 'all'
  const clauses = ['f.property_id = ?']
  const params: (string | number)[] = [property.id]
  if (status !== 'all') { clauses.push('f.status = ?'); params.push(status) }
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT f.*, res.reference, res.check_in, res.check_out, g.first_name || ' ' || g.last_name AS guest,
            (SELECT COALESCE(SUM(amount),0) FROM folio_charges WHERE folio_id = f.id AND voided = 0) AS charges,
            (SELECT COALESCE(SUM(amount),0) FROM payments WHERE folio_id = f.id AND status IN ('recorded','simulated')) AS paid
       FROM folios f JOIN reservations res ON res.id = f.reservation_id JOIN guests g ON g.id = res.guest_id
      WHERE ${clauses.join(' AND ')} ORDER BY f.created_at DESC LIMIT 200`,
    params,
  )
  return c.json({ folios: rows })
})

financeRoutes.get('/folios/:id', requireStaff(['finance']), async (c) => {
  const id = c.req.param('id')
  const folio = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM folios WHERE id = ?', [id])
  if (!folio) return c.json({ error: 'Folio not found.' }, 404)
  const charges = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM folio_charges WHERE folio_id = ? ORDER BY posted_at', [id])
  const payments = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM payments WHERE folio_id = ? ORDER BY created_at', [id])
  const invoice = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM invoices WHERE folio_id = ?', [id])
  return c.json({ folio, charges, payments, invoice })
})

financeRoutes.post('/folios/:id/charges', requireStaff(['finance']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const amount = money(Number(payload.amount))
  const chargeId = crypto.randomUUID()
  await run(c.env.DB, `INSERT INTO folio_charges (id, folio_id, description, department, quantity, unit_price, amount, tax_rate, posted_by, posted_at, voided) VALUES (?,?,?,?,?,?,?,?,?,?,0)`, [
    chargeId, id, String(payload.description), String(payload.department ?? 'other'), Number(payload.quantity ?? 1), amount, amount,
    Number(payload.taxRate ?? 0), staff.name, nowISO(),
  ])
  // update folio totals
  const folio = await one<{ reservation_id: string }>(c.env.DB, 'SELECT reservation_id FROM folios WHERE id = ?', [id])
  if (folio) {
    const total = await one<{ total: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS total FROM folio_charges WHERE folio_id = ? AND voided = 0", [id])
    await run(c.env.DB, 'UPDATE reservations SET total = ?, balance_due = ? - (SELECT COALESCE(SUM(amount),0) FROM payments WHERE folio_id = ? AND status IN (\'recorded\',\'simulated\')) WHERE id = ?', [Number(total?.total ?? 0), Number(total?.total ?? 0), id, folio.reservation_id])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'folio.charge_posted', 'folio_charge', chargeId, String(payload.description))
  return c.json({ ok: true, id: chargeId })
})

financeRoutes.post('/folios/:id/charges/:chargeId/void', requireStaff(['finance']), async (c) => {
  const chargeId = c.req.param('chargeId')
  const staff = c.get('staff')
  await run(c.env.DB, 'UPDATE folio_charges SET voided = 1 WHERE id = ?', [chargeId])
  await audit(c.env.DB, staff.propertyId, staff.name, 'folio.charge_voided', 'folio_charge', chargeId, null)
  return c.json({ ok: true })
})

financeRoutes.post('/folios/:id/payments', requireStaff(['finance']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const folio = await one<{ reservation_id: string }>(c.env.DB, 'SELECT reservation_id FROM folios WHERE id = ?', [id])
  if (!folio) return c.json({ error: 'Folio not found.' }, 404)
  const amount = money(Number(payload.amount))
  const method = String(payload.method ?? 'cash')
  const status = method === 'online' ? 'simulated' : 'recorded'
  const paymentId = crypto.randomUUID()
  const ref = reference('PAY')
  await run(c.env.DB, `INSERT INTO payments (id, property_id, reservation_id, folio_id, amount, currency, method, status, reference, notes, recorded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [
    paymentId, property.id, folio.reservation_id, id, amount, property.currency, method, status, ref,
    typeof payload.notes === 'string' ? payload.notes : null, staff.name, nowISO(),
  ])
  // update balance
  const total = await one<{ total: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS total FROM folio_charges WHERE folio_id = ? AND voided = 0", [id])
  const paid = await one<{ paid: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE folio_id = ? AND status IN ('recorded','simulated')", [id])
  const balance = money(Number(total?.total ?? 0) - Number(paid?.paid ?? 0))
  await run(c.env.DB, 'UPDATE reservations SET balance_due = ?, payment_status = ? WHERE id = ?', [balance, balance <= 0 ? 'paid' : 'partial', folio.reservation_id])
  if (balance <= 0) await run(c.env.DB, "UPDATE folios SET status='settled' WHERE id = ?", [id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'payment.recorded', 'payment', paymentId, `${method} ${amount}`)
  await notify(c.env.DB, { propertyId: property.id, kind: 'payment_recorded', title: `Payment recorded · ${ref}`, body: `${property.currency} ${amount.toFixed(2)} via ${method}.`, entityType: 'payment', entityId: paymentId, roleScope: 'finance,manager,owner' })
  return c.json({ ok: true, id: paymentId, reference: ref, status, balanceDue: balance })
})

financeRoutes.post('/payments/:id/refund', requireStaff(['finance']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const payment = await one<{ id: string; amount: number; reservation_id: string; folio_id: string | null }>(c.env.DB, 'SELECT id, amount, reservation_id, folio_id FROM payments WHERE id = ?', [id])
  if (!payment) return c.json({ error: 'Payment not found.' }, 404)
  const amount = money(Number(payload.amount ?? payment.amount))
  const refundId = crypto.randomUUID()
  const ref = reference('REF')
  await run(c.env.DB, `INSERT INTO refunds (id, payment_id, amount, reason, status, reference, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)`, [refundId, id, amount, String(payload.reason ?? ''), 'recorded', ref, staff.name, nowISO()])
  await run(c.env.DB, "UPDATE payments SET status='refunded' WHERE id = ?", [id])
  if (payment.folio_id) {
    const total = await one<{ total: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS total FROM folio_charges WHERE folio_id = ? AND voided = 0", [payment.folio_id])
    const paid = await one<{ paid: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE folio_id = ? AND status IN ('recorded','simulated')", [payment.folio_id])
    const balance = money(Number(total?.total ?? 0) - Number(paid?.paid ?? 0))
    await run(c.env.DB, 'UPDATE reservations SET balance_due = ?, payment_status = ? WHERE id = ?', [balance, balance <= 0 ? 'paid' : 'partial', payment.reservation_id])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'payment.refunded', 'refund', refundId, `${amount}`)
  return c.json({ ok: true, id: refundId, reference: ref })
})

financeRoutes.post('/folios/:id/invoice', requireStaff(['finance']), async (c) => {
  const id = c.req.param('id')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const folio = await one<{ id: string; reservation_id: string; status: string }>(c.env.DB, 'SELECT id, reservation_id, status FROM folios WHERE id = ?', [id])
  if (!folio) return c.json({ error: 'Folio not found.' }, 404)
  const res = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM reservations WHERE id = ?', [folio.reservation_id])
  const guest = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM guests WHERE id = ?', [String(res?.guest_id)])
  const charges = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM folio_charges WHERE folio_id = ? AND voided = 0 ORDER BY posted_at', [id])
  const subtotal = money(charges.reduce((s, c) => s + Number(c.amount ?? 0), 0))
  const tax = money(charges.filter((c) => String(c.department) === 'tax').reduce((s, c) => s + Number(c.amount ?? 0), 0))
  const total = subtotal
  const paid = await one<{ paid: number }>(c.env.DB, "SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE folio_id = ? AND status IN ('recorded','simulated')", [id])
  const amountPaid = Number(paid?.paid ?? 0)
  const balance = money(total - amountPaid)
  const count = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM invoices WHERE property_id = ?', [property.id])
  const number = `INV-${new Date().getFullYear()}-${String(Number(count?.count ?? 0) + 1).padStart(4, '0')}`
  const invoiceId = crypto.randomUUID()
  const now = nowISO()
  const statements = [
    c.env.DB.prepare(`INSERT INTO invoices (id, property_id, reservation_id, folio_id, number, status, guest_name, guest_email, guest_address, issued_at, due_at, subtotal, tax_total, discount_total, total, amount_paid, balance, currency, tax_note, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      invoiceId, property.id, folio.reservation_id, id, number, balance <= 0 ? 'paid' : 'issued', `${guest?.first_name ?? ''} ${guest?.last_name ?? ''}`.trim(),
      String(guest?.email ?? ''), null, now, null, total - tax, tax, 0, total, amountPaid, balance, property.currency, property.tax_note, null, now,
    ),
    ...charges.map((ch) =>
      c.env.DB.prepare('INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount, tax_rate) VALUES (?,?,?,?,?,?,?)').bind(
        crypto.randomUUID(), invoiceId, String(ch.description), Number(ch.quantity ?? 1), Number(ch.unit_price ?? 0), Number(ch.amount ?? 0), Number(ch.tax_rate ?? 0),
      ),
    ),
  ]
  await c.env.DB.batch(statements)
  await audit(c.env.DB, staff.propertyId, staff.name, 'invoice.generated', 'invoice', invoiceId, number)
  await notify(c.env.DB, { propertyId: property.id, kind: 'invoice_issued', title: `Invoice ${number}`, body: `Total ${property.currency} ${total.toFixed(2)}.`, entityType: 'invoice', entityId: invoiceId, roleScope: 'finance,manager,owner' })
  return c.json({ ok: true, id: invoiceId, number, total, balance })
})

financeRoutes.get('/invoices', requireStaff(['finance']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const rows = await all<Record<string, unknown>>(db, 'SELECT * FROM invoices WHERE property_id = ? ORDER BY created_at DESC LIMIT 200', [property.id])
  return c.json({ invoices: rows })
})

financeRoutes.get('/invoices/:id', requireStaff(['finance']), async (c) => {
  const id = c.req.param('id')
  const invoice = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM invoices WHERE id = ?', [id])
  if (!invoice) return c.json({ error: 'Invoice not found.' }, 404)
  const items = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid', [id])
  return c.json({ invoice, items })
})
