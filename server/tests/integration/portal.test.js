import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import { testServer } from '../fixture.js'

const origin = 'http://localhost:5173'
const password = 'Portal test password'
let api, landlord, tenant, stranger, admin
before(async () => {
  api = await testServer(origin, () => {})
  async function register(name, role) {
    const credentials = { name, role, email: name + '@example.com', password }
    if (role === 'admin') await api.User.create({ ...credentials, passwordHash: await bcrypt.hash(password, 10) })
    const result = await call(null, 'auth/' + (role === 'admin' ? 'login' : 'register'), credentials)
    return result.headers.get('set-cookie').split(';')[0]
  }
  landlord = await register('owner', 'landlord')
  tenant = await register('renter', 'tenant')
  stranger = await register('stranger', 'tenant')
  admin = await register('manager', 'admin')
})
after(() => api?.close())

const call = (cookie, path, body) => fetch(api.url + '/api/' + path, {
  headers: { cookie: cookie || '', origin, 'Content-Type': 'application/json' },
  method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
})
const dashboard = async (cookie, role = 'tenant') => (await call(cookie, 'dashboard/' + role)).json()

test('invitation, isolated lease history, receipt authorization, maintenance and revocation', async () => {
  let property = (await (await call(landlord, 'landlord/properties', { name: 'Wood House', address: '5 Main Street' })).json()).property
  async function save(action, values) {
    const res = await call(landlord, 'landlord/properties/' + property._id + '/' + action, { version: property.__v, ...values })
    const data = await res.json()
    assert.equal(res.status, 200, data.error)
    property = data.property
    return data.link
  }
  await save('lease', { name: 'Previous', email: 'earlier@example.com', start: '2020-01', end: '2020-12', rent: '400', dueDay: 5 })
  await save('lease', { name: 'Current', email: 'renter@example.com', start: '2021-01', rent: '820', dueDay: 31 })
  const leaseId = property.leases[1]._id
  const old = { leaseId: property.leases[0]._id, month: '2020-01', method: 'Cash', amount: '400', date: '2020-01-05' }
  await save('payment', old)
  await save('payment', { ...old, leaseId, month: '2021-01', date: '2021-01-31' })
  const invite = async () => new URL(await save('invite', { leaseId })).hash.slice(1)
  const accept = (who, token) => call(who, 'tenant/invitation', { token, accept: true })
  const expired = await invite()
  const Property = api.User.db.model('Property')
  await Property.updateOne({ _id: property._id }, { $set: { 'leases.1.inviteExpires': new Date(0) } })
  assert.equal((await accept(tenant, expired)).status, 400)
  const replaced = await invite()
  const token = await invite()
  assert.equal(property.leases[1].inviteHash, undefined)
  assert.equal((await accept(tenant, replaced)).status, 400)
  assert.equal((await accept(stranger, token)).status, 400)
  assert.deepEqual((await dashboard(tenant)).rentals, [])
  assert.equal((await accept(tenant, token)).status, 204)
  assert.equal((await accept(tenant, token)).status, 400)
  const rental = (await dashboard(tenant)).rentals[0]
  assert.equal(rental.payments.length, 1)
  assert.equal(rental.landlord.email, 'owner@example.com')
  assert.equal(rental.payments[0].month, '2021-01')
  assert.equal(rental.leases, undefined)
  const receipt = 'receipts/' + rental.payments[0]._id
  assert.equal((await call(stranger, receipt)).status, 404)
  assert.equal((await call(tenant, 'receipts/' + property.payments[0]._id)).status, 404)
  const pdf = await call(tenant, receipt)
  assert.match(pdf.headers.get('content-type'), /application\/pdf/)
  assert.equal(Buffer.from(await pdf.arrayBuffer()).toString('ascii', 0, 5), '%PDF-')
  const complaint = { leaseId, title: 'Tap', description: 'Leaking', priority: 'Urgent', status: 'Resolved' }
  assert.equal((await call(stranger, 'tenant/requests', complaint)).status, 403)
  assert.equal((await call(tenant, 'tenant/requests', complaint)).status, 201)
  property = (await dashboard(landlord, 'landlord')).properties[0]
  const repair = property.repairs[0]
  assert.equal(repair.status, 'Open')
  await save('repair', { ...repair, repairId: repair._id, status: 'In progress', notes: 'Internal', response: 'Visit tomorrow' })
  const updated = (await dashboard(tenant)).rentals[0].repairs[0]
  assert.equal(updated.response, 'Visit tomorrow')
  assert.equal(updated.notes, undefined)
  const report = await dashboard(admin, 'admin')
  assert.equal(report.units[0].linked, 1)
  assert.equal(report.units[0].requests[0].status, 'In progress')
  assert.equal(report.units[0].requests[0].description, undefined)
  await save('revoke', { leaseId })
  assert.deepEqual((await dashboard(tenant)).rentals, [])
  assert.equal((await call(tenant, receipt)).status, 404)
})

test('admin suspension revokes sessions and protects admin roles', async () => {
  const { users } = await dashboard(admin, 'admin')
  const target = users.find(u => u.name === 'renter')
  assert.equal(target.passwordHash, undefined)
  assert.equal(target.sessions, undefined)
  const change = { id: target._id, suspended: true, reason: 'Review' }
  assert.equal((await call(landlord, 'admin/access', change)).status, 403)
  assert.equal((await call(admin, 'admin/access', { ...change, id: users.find(u => u.role === 'admin')._id })).status, 409)
  assert.equal((await call(admin, 'admin/access', change)).status, 200)
  assert.equal((await call(tenant, 'dashboard/tenant')).status, 401)
  const login = () => call(null, 'auth/login', { email: target.email, password })
  assert.equal((await login()).status, 403)
  assert.equal((await call(admin, 'admin/access', { ...change, suspended: false })).status, 200)
  assert.equal((await call(tenant, 'dashboard/tenant')).status, 401)
  assert.equal((await login()).status, 200)
})
