import { Hono } from 'hono'
import { privateJson } from '../auth'
import { id, now } from '../db'
import type { AppContext } from '../env'

export const autoAndNotify = new Hono<AppContext>()

// --- AUTOMATION RULES ---
autoAndNotify.get('/automations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const rows = await db.prepare(`SELECT * FROM automation_rules WHERE owner_sub = ? ORDER BY created_at DESC`).bind(owner).all()
  return privateJson(c, { items: rows.results })
})

autoAndNotify.post('/automations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{ name: string; triggerEvent: string; actionType: string; config?: string }>()
  if (!input.name || !input.triggerEvent || !input.actionType) {
    return c.json({ error: 'Name, trigger, and action are required' }, 400)
  }

  const ruleId = id()
  await db
    .prepare(
      `INSERT INTO automation_rules (id, owner_sub, name, trigger_event, action_type, config, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    )
    .bind(ruleId, owner, input.name.trim(), input.triggerEvent, input.actionType, input.config || null, now())
    .run()

  return privateJson(c, { success: true, id: ruleId }, 201)
})

autoAndNotify.patch('/automations/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{ isActive: boolean }>()
  await db
    .prepare(`UPDATE automation_rules SET is_active = ? WHERE owner_sub = ? AND id = ?`)
    .bind(input.isActive ? 1 : 0, owner, c.req.param('id'))
    .run()
  return privateJson(c, { success: true })
})

// --- NOTIFICATIONS ---
autoAndNotify.get('/notifications', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const rows = await db
    .prepare(`SELECT * FROM notifications WHERE owner_sub = ? ORDER BY created_at DESC LIMIT 50`)
    .bind(owner)
    .all()
  const unread = (rows.results as Array<{ read_at: number | null }>).filter((n) => !n.read_at).length
  return privateJson(c, { items: rows.results, unreadCount: unread })
})

autoAndNotify.post('/notifications/read-all', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await db.prepare(`UPDATE notifications SET read_at = ? WHERE owner_sub = ? AND read_at IS NULL`).bind(now(), owner).run()
  return privateJson(c, { success: true })
})

// --- AUDIT LOGS ---
autoAndNotify.get('/audit-logs', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const rows = await db
    .prepare(`SELECT * FROM audit_logs WHERE owner_sub = ? ORDER BY created_at DESC LIMIT 100`)
    .bind(owner)
    .all()
  return privateJson(c, { items: rows.results })
})
