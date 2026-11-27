import { Hono } from 'hono'

import { csrfProtection, requireUser } from './auth'
import { requireDb } from './db'
import type { AppContext, Env } from './env'
import { payloadProtection, rateLimiter, requestContextMiddleware } from './security'
import { activities } from './routes/activities'
import { aiRouter } from './routes/ai'
import { autoAndNotify } from './routes/autoAndNotify'
import { companies } from './routes/companies'
import { contacts } from './routes/contacts'
import { deals } from './routes/deals'
import { files } from './routes/files'
import { leads } from './routes/leads'
import { reportsRouter } from './routes/reports'
import { salesOps } from './routes/salesOps'
import { tasks } from './routes/tasks'
import { teamRouter } from './routes/team'
import { workspace } from './routes/workspace'

const app = new Hono<AppContext>()

// Production Security & Observability Middlewares
app.use('*', requestContextMiddleware)
app.use('/api/*', rateLimiter(300, 60_000))
app.use('/api/*', payloadProtection)

// Direct System Status
app.get('/api/auth/status', (c) => {
  c.header('Cache-Control', 'private, no-store')
  return c.json({
    mode: c.env.FREEBUFF_CLIENT_ID ? 'freebuff' : 'direct',
    database: Boolean(c.env.DB),
    files: Boolean(c.env.FILES),
    aiConfigured: Boolean(c.env.OPENAI_API_KEY || c.env.GEMINI_API_KEY || c.env.ANTHROPIC_API_KEY),
  })
})

app.get('/api/health', (c) => c.json({ ok: true, status: 'operational', platform: 'ESSENZIAT REVENUE OS', timestamp: Date.now() }))

// Direct Application API with Tenant & CSRF Protection
const api = new Hono<AppContext>()
api.use('*', requireUser, requireDb, csrfProtection)

api.route('/', workspace)
api.route('/leads', leads)
api.route('/contacts', contacts)
api.route('/companies', companies)
api.route('/deals', deals)
api.route('/tasks', tasks)
api.route('/activities', activities)
api.route('/sales', salesOps)
api.route('/team', teamRouter)
api.route('/system', autoAndNotify)
api.route('/reports', reportsRouter)
api.route('/files', files)
api.route('/ai', aiRouter)

app.route('/api', api)

app.onError((error, c) => {
  console.error('API Error:', error)
  // Sanitize client-facing error message
  const status = error && 'status' in error && typeof error.status === 'number' ? error.status : 500
  return c.json({ error: error.message || 'An unexpected internal error occurred.' }, status as never)
})

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Endpoint not found.' }, 404) : c.env.ASSETS.fetch(c.req.raw)))

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return Promise.resolve(app.fetch(request, env, ctx))
  },
}
