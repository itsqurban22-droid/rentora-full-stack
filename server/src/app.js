import { randomBytes } from 'node:crypto'
import express from 'express'
import helmet from 'helmet'
import { fileURLToPath } from 'node:url'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { normalizeEmail, publicUser, roles, validPassword } from './modules/users/user.js'
import { requireRole, sessions } from './modules/auth/session.js'
import { digest, sendReset } from './modules/auth/recovery.js'
import { landlordRoutes } from './modules/properties/routes.js'
import { publicProperty } from './modules/properties/property.js'
import { rentalsFor, tenantRoutes } from './modules/leases/tenant.js'
import { administration, adminRoutes } from './modules/admin/routes.js'
import { downloadReceipt } from './modules/receipts/pdf.js'

const workFactor = 12
const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), workFactor)
const passwordMessage = 'Use at least 12 characters and at most 72 bytes.'
const limit = max => rateLimit({
  windowMs: 15 * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
})

export function createApp({ User, config, deliver, invite }) {
  const app = express()
  const session = sessions(User, config)
  app.disable('x-powered-by')
  if (config.production) {
    app.use(helmet())
    if (config.proxyHops) app.set('trust proxy', config.proxyHops)
  }
  app.get('/api/health', (req, res) => {
    const ready = User.db.readyState === 1
    res.status(ready ? 200 : 503).json({ ready })
  })
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method === 'POST') {
      if (req.get('origin') !== config.origin) return res.status(403).json({ error: 'Invalid request origin.' })
      if (!req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' })
    }
    next()
  })
  app.use(express.json({ limit: '8kb' }), cookieParser())

  app.post('/api/auth/register', limit(15), async (req, res) => {
    const { name, role, password } = req.body
    const email = normalizeEmail(req.body.email)
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ error: 'Enter your name using up to 80 characters.' })
    }
    if (!['landlord', 'tenant'].includes(role)) return res.status(400).json({ error: 'Choose landlord or tenant.' })
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' })
    if (!validPassword(password)) return res.status(400).json({ error: passwordMessage })
    const passwordHash = await bcrypt.hash(password, workFactor)
    const user = await User.create({ name, email, role, passwordHash })
    await session.issue(res, user, 201)
  })

  app.post('/api/auth/login', limit(20), async (req, res) => {
    const { password } = req.body
    const email = normalizeEmail(req.body.email)
    const user = email && await User.findOne({ email }).select('+passwordHash')
    const matches = validPassword(password) && await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
    if (!matches || !user) return res.status(401).json({ error: 'Email or password is incorrect.' })
    if (user.suspended) return res.status(403).json({ error: 'Your account is suspended. Contact an administrator.' })
    await session.issue(res, user, 200)
  })

  app.post('/api/auth/logout', session.logout)
  app.get('/api/auth/me', async (req, res) => {
    const user = await session.currentUser(req)
    res.json({ user: user ? publicUser(user) : null })
  })
  const Property = User.db.model('Property')
  app.post('/api/landlord/properties/:id/invite', limit(30))
  app.use('/api/landlord', session.authenticate, requireRole('landlord'), landlordRoutes(Property, config, invite))
  app.use('/api/tenant', session.authenticate, requireRole('tenant'), tenantRoutes(Property))
  app.use('/api/admin', session.authenticate, requireRole('admin'), adminRoutes(User))
  app.get('/api/receipts/:id', session.authenticate, downloadReceipt(Property))
  for (const role of roles) {
    app.get('/api/dashboard/' + role, session.authenticate, requireRole(role), async (req, res) => {
      const result = { user: publicUser(req.user), memberSince: req.user.createdAt }
      if (role === 'landlord') {
        const records = await Property.find({ owner: req.user._id }).sort({ createdAt: -1 })
        result.properties = records.map(publicProperty)
      }
      if (role === 'tenant') result.rentals = await rentalsFor(Property, req.user)
      if (role === 'admin') Object.assign(result, await administration(User, Property))
      res.json(result)
    })
  }

  app.post('/api/auth/forgot-password', limit(6), (req, res) => {
    const email = normalizeEmail(req.body.email)
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' })
    // Keep response timing independent of the account lookup and email delivery.
    sendReset(User, email, config.origin, deliver).catch(() => console.error('Password reset delivery failed.'))
    res.status(202).json({ local: !!config.localDelivery })
  })

  app.post('/api/auth/reset-password', limit(12), async (req, res) => {
    const { token, password } = req.body
    const invalid = () => res.status(400).json({ error: 'This link is invalid or expired. Request a new link.' })
    if (!validPassword(password)) return res.status(400).json({ error: passwordMessage })
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return invalid()
    const passwordHash = await bcrypt.hash(password, workFactor)
    const updated = await User.updateOne(
      { resetHash: digest(token), resetExpires: { $gt: new Date() } },
      { $set: { passwordHash, sessions: [] }, $unset: { resetHash: 1, resetExpires: 1 } },
    )
    if (!updated.matchedCount) return invalid()
    session.clear(res)
    res.sendStatus(204)
  })

  app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found.' }))
  if (config.production) {
    const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url))
    app.use(express.static(dist))
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }))
  }
  app.use((err, req, res, next) => {
    if (err.name === 'VersionError') return res.status(409).json({ error: 'Records changed. Refresh and try again.' })
    if (err.code === 11000) return res.status(409).json({ error: 'This email is already registered. Try logging in.' })
    if (err.status === 400 || err.status === 413) return res.status(err.status).json({ error: 'Invalid request body.' })
    console.error('API request failed', err.name)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })
  return app
}
