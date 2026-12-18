import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { testServer } from '../fixture.js'

const origin = 'http://localhost:5173'
let api, owner, other, tenant
async function post(path, body, cookie = owner) {
  const response = await fetch(api.url + '/api/' + path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie || '' },
    body: JSON.stringify(body),
  })
  return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
async function dashboard(cookie) {
  const result = await fetch(api.url + '/api/dashboard/landlord', { headers: { Cookie: cookie } })
  return (await result.json()).properties
}
before(async () => {
  api = await testServer(origin, () => {})
  async function register(name, role = 'landlord') {
    return (await post('auth/register', { name, email: name + '@example.com', password: 'Test rental password', role })).cookie
  }
  owner = await register('owner')
  other = await register('other')
  tenant = await register('tenant', 'tenant')
})
after(() => api.close())

const base = 'landlord/properties'
const address = { name: 'Oak House', address: '20 Oak Street', unit: '4B' }
const lease = { name: 'Sam', email: 'sam@example.com', start: '2020-02', dueDay: '31', rent: '1200.25' }
const update = (p, action, body, cookie) => post(base + '/' + p._id + '/' + action, { ...body, version: p.__v }, cookie)

test('records are private to each landlord and address + unit is unique per owner', async () => {
  assert.equal((await post(base, address, '')).status, 401)
  assert.equal((await post(base, address, tenant)).status, 403)
  assert.equal((await post(base, { ...address, name: ' ' })).status, 400)
  const { data: { property } } = await post(base, address)
  assert.equal((await post(base, { ...address, unit: '4b' })).status, 409)
  assert.equal((await update(property, 'lease', lease, other)).status, 404)
  assert.deepEqual(await dashboard(other), [])
  assert.equal((await post(base, address, other)).status, 201)
})

test('leases, partial payments, stale edits, corrections and retained receipt details', async () => {
  let p = (await post(base, { ...address, unit: 'A' })).data.property
  assert.equal((await update(p, 'lease', { ...lease, rent: '1.234' })).status, 400)
  p = (await update(p, 'lease', lease)).data.property
  assert.equal((await update(p, 'lease', lease)).status, 409)
  assert.equal((await update(p, 'archive', {})).status, 400)
  const leaseId = p.leases[0]._id
  const payment = { leaseId, amount: '600.10', month: '2020-02', date: '2020-02-02', method: 'Cash' }
  for (const invalid of [{ amount: '-2' }, { date: '2020-02-31' }, { month: '2019-12' }]) {
    assert.equal((await update(p, 'payment', { ...payment, ...invalid })).status, 400)
  }
  const attempts = await Promise.all([1, 2].map(() => update(p, 'payment', payment)))
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409])
  p = attempts.find(r => r.status === 200).data.property
  assert.equal(p.payments[0].amount, 60010)
  assert.equal((await update(p, 'payment', { ...payment, amount: '600.16' })).status, 409)
  assert.equal((await update(p, 'lease', { ...lease, leaseId, rent: '700' })).status, 400)
  p = (await update(p, 'payment', { ...payment, amount: '600.15' })).data.property
  p = (await update(p, 'lease', { ...lease, leaseId, end: '2020-02' })).data.property
  p = (await update(p, 'lease', { ...lease, start: '2020-03', name: 'Taylor' })).data.property
  p = (await update(p, 'edit', { ...address, name: 'Renamed', unit: 'A' })).data.property
  assert.equal(p.payments[0].property, 'Oak House · A')
  p = (await update(p, 'void', { paymentId: p.payments[0]._id, reason: 'Correction' })).data.property
  assert.ok(p.payments[0].voidedAt)
  const saved = (await dashboard(owner)).find(item => item._id === p._id)
  assert.equal(saved.payments.length, 2)
  assert.equal(saved.leases.length, 2)
})

test('maintenance is editable, resolved before archive, and preserved on restore', async () => {
  let p = (await post(base, { ...address, unit: 'B' })).data.property
  const data = { title: 'Leak', priority: 'Urgent', status: 'Open' }
  p = (await update(p, 'repair', data)).data.property
  assert.equal((await update(p, 'archive', {})).status, 400)
  p = (await update(p, 'repair', { ...data, repairId: p.repairs[0]._id, status: 'Resolved' })).data.property
  p = (await update(p, 'archive', {})).data.property
  assert.equal(p.archived, true)
  assert.equal((await update(p, 'lease', lease)).status, 400)
  p = (await update(p, 'restore', {})).data.property
  assert.equal(p.archived, false)
  assert.equal(p.repairs[0].status, 'Resolved')
})
