import { Hono } from 'hono'

import { ensureSchema, type Env } from './db'
import { publicRoutes } from './routes/public'
import { guestRoutes } from './routes/guest'
import { authRoutes, adminRoutes } from './routes/admin'

const app = new Hono<{ Bindings: Env }>()

app.use('/api/*', async (c, next) => {
  await ensureSchema(c.env.DB)
  await next()
})

app.route('/api', publicRoutes)
app.route('/api/guest', guestRoutes)
app.route('/api/auth', authRoutes)
app.route('/api/admin', adminRoutes)

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Something went wrong on our side.' }, 500)
})

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default app
