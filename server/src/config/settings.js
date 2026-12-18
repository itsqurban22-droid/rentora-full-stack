import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { localDir } from '../db/connect.js'

export function settings() {
  const path = new URL('../../.env', import.meta.url)
  const env = { ...(existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}), ...process.env }
  const production = env.NODE_ENV === 'production'
  const origin = env.APP_ORIGIN || 'http://localhost:5173'
  const port = Number(env.PORT || 5000)
  if (new URL(origin).origin !== origin || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Check APP_ORIGIN and PORT in server/.env.')
  }
  if (production && (!env.MONGODB_URI || !env.SMTP_URL || !env.MAIL_FROM || !origin.startsWith('https://'))) {
    throw new Error('Production requires MONGODB_URI, SMTP_URL, MAIL_FROM and an HTTPS APP_ORIGIN.')
  }
  let secret = env.JWT_SECRET
  if (!production) {
    mkdirSync(localDir, { recursive: true })
    if (!secret) {
      const file = join(localDir, 'jwt.key')
      if (!existsSync(file)) writeFileSync(file, randomBytes(48).toString('hex'), { flag: 'wx', mode: 0o600 })
      secret = readFileSync(file, 'utf8').trim()
    }
  }
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must contain at least 32 bytes.')
  const proxyHops = Number(env.TRUST_PROXY_HOPS ?? 0)
  if (!Number.isInteger(proxyHops) || proxyHops < 0) throw new Error('Invalid TRUST_PROXY_HOPS.')
  return { origin, port, secret, uri: env.MONGODB_URI, smtp: env.SMTP_URL, from: env.MAIL_FROM, production, proxyHops }
}
