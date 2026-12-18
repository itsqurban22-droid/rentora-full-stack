import { once } from 'node:events'
import { createApp } from './app.js'
import { settings } from './config/settings.js'
import { connectDatabase } from './db/connect.js'
import { resetDelivery } from './modules/auth/recovery.js'
import nodemailer from 'nodemailer'

export async function startApi() {
  const config = settings()
  const deliver = resetDelivery(config)
  const db = await connectDatabase({ uri: config.uri })
  const mail = config.smtp && nodemailer.createTransport(config.smtp)
  const invite = mail && ((to, url) => mail.sendMail({
    from: config.from, to, subject: 'Your Rentora lease invitation',
    text: 'Log in or register as a tenant using this email address to review your lease. This link expires in 72 hours.\n\n' + url,
  }))
  const app = createApp({ User: db.User, config: { ...config, localDelivery: !config.smtp }, deliver, invite })
  const server = app.listen(config.port, config.production ? '0.0.0.0' : '127.0.0.1')
  try {
    await once(server, 'listening')
  } catch (error) {
    await db.close()
    throw error
  }
  console.log('Rentora API connected to MongoDB on API port', config.port)
  return {
    port: config.port,
    async close() {
      await new Promise(resolve => server.close(resolve))
      await db.close()
    },
  }
}
