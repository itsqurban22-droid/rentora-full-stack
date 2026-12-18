import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { once, EventEmitter } from 'node:events'
import bcrypt from 'bcrypt'
import { testServer } from '../fixture.js'

const origin = 'http://localhost:5173'
const inbox = new EventEmitter()
let api
before(async () => {
  api = await testServer(origin, (email, url) => inbox.emit(email, url))
})
after(async () => api?.close())

const account = { email: 'alex@example.com', password: 'a long password', name: 'Alex', role: 'landlord' }
const post = (path, data, cookie = '', from = origin) => fetch(api.url + '/api/auth/' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: from, Cookie: cookie },
  body: JSON.stringify(data),
})
const dashboard = (role, cookie = '') => fetch(api.url + '/api/dashboard/' + role, { headers: { Cookie: cookie } })
const cookieOf = res => res.headers.get('set-cookie').split(';')[0]

test('rejects invalid accounts, public admin creation and off-site POSTs', async () => {
  for (const invalid of [{ role: 'admin' }, { name: ' ' }, { email: 'bad' }, { password: 'short' }, { password: '😎'.repeat(20) }]) {
    assert.equal((await post('register', { ...account, ...invalid })).status, 400)
  }
  assert.equal((await post('register', account, '', 'https://other.example')).status, 403)
  assert.equal(await api.User.countDocuments(), 0)
})

test('unique emails, hashed passwords, role guards and revocation on logout', async () => {
  const response = await post('register', account)
  assert.equal(response.status, 201)
  const cookie = cookieOf(response)
  assert.match(response.headers.get('set-cookie'), /HttpOnly/)
  assert.match(response.headers.get('set-cookie'), /SameSite=Lax/)
  assert.deepEqual(await response.json(), { user: { name: 'Alex', email: account.email, role: 'landlord' } })
  const user = await api.User.findOne({ email: account.email }).select('+passwordHash')
  assert.ok(await bcrypt.compare(account.password, user.passwordHash))
  assert.equal((await post('register', { ...account, email: ' ALEX@example.com ' })).status, 409)
  assert.equal((await dashboard('landlord')).status, 401)
  assert.equal((await dashboard('landlord', cookie)).status, 200)
  assert.equal((await dashboard('tenant', cookie)).status, 403)
  assert.equal((await dashboard('admin', cookie)).status, 403)
  assert.equal((await post('logout', {}, cookie)).status, 204)
  assert.equal((await dashboard('landlord', cookie)).status, 401)
})

test('private admin can log in but cannot read tenant dashboard', async () => {
  const admin = { ...account, email: 'admin@example.com', role: 'admin' }
  await api.User.create({ ...admin, passwordHash: await bcrypt.hash(admin.password, 10) })
  const cookie = cookieOf(await post('login', admin))
  assert.equal((await dashboard('admin', cookie)).status, 200)
  assert.equal((await dashboard('tenant', cookie)).status, 403)
})

test('recovery rejects expired and reused tokens and revokes existing sessions', async () => {
  const tenant = { ...account, email: 't@example.com', role: 'tenant' }
  const cookie = cookieOf(await post('register', tenant))
  const email = tenant.email
  const unknown = await post('forgot-password', { email: 'unknown@example.com' })
  const generic = await unknown.json()
  async function getLink() {
    const message = once(inbox, email, { signal: AbortSignal.timeout(5000) })
    const res = await post('forgot-password', { email })
    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), generic)
    const [url] = await message
    return new URL(url).hash.slice(1)
  }
  const password = 'different password'
  const expired = await getLink()
  await api.User.updateOne({ email }, { resetExpires: new Date(0) })
  assert.equal((await post('reset-password', { token: expired, password })).status, 400)
  const token = await getLink()
  const stored = await api.User.findOne({ email }).select('+resetHash')
  assert.notEqual(stored.resetHash, token)
  const responses = await Promise.all([1, 2].map(() => post('reset-password', { token, password })))
  assert.deepEqual(responses.map(r => r.status).sort(), [204, 400])
  assert.equal((await dashboard('tenant', cookie)).status, 401)
  assert.equal((await post('login', tenant)).status, 401)
  assert.equal((await post('login', { email, password })).status, 200)
})
