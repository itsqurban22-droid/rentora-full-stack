import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { settings } from '../../config/settings.js'
import { connectDatabase } from '../../db/connect.js'
import { normalizeEmail } from '../users/user.js'
import { sendReset } from '../auth/recovery.js'

const email = normalizeEmail(process.argv[2])
const name = process.argv[3]?.trim()
if (!email || !name || name.length > 80) throw new Error('Usage: npm run admin:create -- email "Full name"')

const config = settings()
const { User, close } = await connectDatabase({ uri: config.uri })
try {
  const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12)
  await User.create({ name, email, passwordHash, role: 'admin' })
  await sendReset(User, email, config.origin, (_, url) => {
    console.log('Private first sign-in link (expires in 15 minutes)\n' + url)
  })
} catch (error) {
  if (error.code !== 11000) throw error
  console.error('Email already registered. No permissions were changed.')
  process.exitCode = 1
} finally {
  await close()
}
