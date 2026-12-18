import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { publicUser } from '../users/user.js'

const day = 24 * 60 * 60 * 1000

export function sessions(User, { secret, production }) {
  const name = production ? '__Host-rentora' : 'rentora'
  const options = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' }
  const issuer = 'rentora'

  async function issue(res, user, status) {
    const id = randomUUID()
    // Guard against a concurrent reset between password verification and sign-in.
    const result = await User.updateOne(
      { _id: user._id, passwordHash: user.passwordHash, suspended: { $ne: true } },
      { $push: { sessions: { $each: [id], $slice: -10 } } },
    )
    if (!result.matchedCount) return res.status(401).json({ error: 'Please log in again.' })
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256', subject: user.id, jwtid: id, expiresIn: '1d', issuer,
    })
    res.cookie(name, token, { ...options, maxAge: day })
    res.status(status).json({ user: publicUser(user) })
  }

  function claims(req) {
    try {
      return jwt.verify(req.cookies[name], secret, { algorithms: ['HS256'], issuer })
    } catch {
      return null
    }
  }

  async function currentUser(req) {
    const token = claims(req)
    return token && User.findOne({ _id: token.sub, sessions: token.jti, suspended: { $ne: true } })
  }

  async function authenticate(req, res, next) {
    const user = await currentUser(req)
    if (!user) return res.status(401).json({ error: 'Log in to continue.' })
    req.user = user
    next()
  }

  const clear = res => res.clearCookie(name, options)

  async function logout(req, res) {
    const token = claims(req)
    if (token) await User.updateOne({ _id: token.sub }, { $pull: { sessions: token.jti } })
    clear(res)
    res.sendStatus(204)
  }

  return { issue, currentUser, authenticate, logout, clear }
}

export const requireRole = role => (req, res, next) => {
  if (req.user.role !== role) return res.status(403).json({ error: 'This page belongs to another role.' })
  next()
}
