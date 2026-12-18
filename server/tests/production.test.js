import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { connectDatabase } from '../src/db/connect.js'
import { createApp } from '../src/app.js'

test('production serves the compiled app, protects unknown API paths and sets secure cookies', async () => {
  const db = await connectDatabase({ temporary: true })
  const config = { production: true, origin: 'https://rentora.example', secret: randomBytes(40).toString('hex') }
  const app = createApp({ User: db.User, config })
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + server.address().port
    assert.deepEqual(await (await fetch(url + '/api/health')).json(), { ready: true })
    assert.equal((await fetch(url + '/api/unknown')).status, 404)
    const route = await fetch(url + '/dashboard/tenant')
    assert.ok(route.headers.has('content-security-policy'))
    const html = await route.text()
    const script = html.match(/src="(\/assets\/[^"]+\.js)"/)[1]
    assert.match((await fetch(url + script)).headers.get('content-type'), /javascript/)
    const response = await fetch(url + '/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.origin },
      body: JSON.stringify({ name: 'Example', email: 'smoke@example.com', role: 'tenant', password: 'Production test only' }),
    })
    assert.equal(response.status, 201)
    const cookie = response.headers.get('set-cookie')
    assert.match(cookie, /^__Host-rentora=/)
    assert.match(cookie, /Secure/)
    assert.match(cookie, /HttpOnly/)
  } finally {
    await new Promise(resolve => server.close(resolve))
    await db.close()
  }
})
