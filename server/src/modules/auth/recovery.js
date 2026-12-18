import { createHash, randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import nodemailer from 'nodemailer'
import { localDir } from '../../db/connect.js'

export const digest = token => createHash('sha256').update(token).digest('hex')

export function resetDelivery({ smtp, from, production }) {
  if (smtp && from) {
    const transport = nodemailer.createTransport(smtp)
    return (email, url) => transport.sendMail({
      from, to: email, subject: 'Reset your Rentora password',
      text: 'Use this link within 15 minutes to reset your Rentora password.\n\n' + url +
        '\n\nIf you did not request this change, ignore this email.',
    })
  }
  if (production || smtp || from) throw new Error('Configure both SMTP_URL and MAIL_FROM.')
  return async (_, url) => {
    await writeFile(join(localDir, 'reset-link.txt'), url + '\n', { mode: 0o600 })
    console.info('Local password reset link saved to server/.local/reset-link.txt')
  }
}

export async function sendReset(User, email, origin, deliver) {
  const token = randomBytes(32).toString('hex')
  const resetHash = digest(token)
  const user = await User.findOneAndUpdate({ email }, {
    resetHash, resetExpires: new Date(Date.now() + 15 * 60 * 1000),
  })
  if (!user) return
  // A fragment stays out of HTTP request URLs and access logs.
  const url = origin + '/reset-password#' + token
  await deliver(user.email, url)
}
