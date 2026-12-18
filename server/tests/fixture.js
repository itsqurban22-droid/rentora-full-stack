import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/db/connect.js'

export async function testServer(origin, deliver) {
  const db = await connectDatabase({ temporary: true })
  const config = { origin, secret: randomBytes(48).toString('hex') }
  const app = createApp({ User: db.User, config, deliver })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    User: db.User,
    url: 'http://127.0.0.1:' + server.address().port,
    async close() {
      await new Promise(resolve => server.close(resolve))
      await db.close()
    },
  }
}
