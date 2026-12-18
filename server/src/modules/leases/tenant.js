import { Router } from 'express'
import { digest } from '../auth/recovery.js'

const same = (id, other) => String(id) === String(other)

export async function rentalsFor(Property, user) {
  const units = await Property.find({ 'leases.tenantId': user._id })
    .populate({ path: 'owner', model: 'User', select: 'name email' }).lean()
  // Each response represents one linked lease. A unit may have other households.
  return units.flatMap(unit => unit.leases.filter(l => same(l.tenantId, user._id)).map(lease => ({
    _id: lease._id, name: unit.name, address: unit.address, unit: unit.unit, archived: unit.archived,
    landlord: { name: unit.owner.name, email: unit.owner.email },
    start: lease.start, end: lease.end, dueDay: lease.dueDay, rent: lease.rent,
    payments: unit.payments.filter(p => same(p.leaseId, lease._id))
      .map(({ _id, amount, month, date, method, reference, voidedAt }) => ({ _id, amount, month, date, method, reference, voidedAt })),
    repairs: unit.repairs.filter(r => same(r.leaseId, lease._id))
      .map(({ _id, title, description, priority, status, createdAt, response }) =>
        ({ _id, title, description, priority, status, createdAt, response })),
  })))
}

export function tenantRoutes(Property) {
  const router = Router()
  router.post('/invitation', async (req, res) => {
    const { token, accept } = req.body
    const invalid = () => res.status(400).json({ error: 'This invitation expired, was used or belongs to a different email address.' })
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return invalid()
    const match = { email: req.user.email, inviteHash: digest(token), inviteExpires: { $gt: new Date() }, tenantId: null }
    const filter = { archived: false, leases: { $elemMatch: match } }
    if (accept === true) {
      const result = await Property.updateOne(filter, {
        $set: { 'leases.$.tenantId': req.user._id, 'leases.$.linkedAt': new Date() },
        $unset: { 'leases.$.inviteHash': 1, 'leases.$.inviteExpires': 1 },
        $inc: { __v: 1 },
      })
      if (!result.modifiedCount) return invalid()
      return res.sendStatus(204)
    }
    const unit = await Property.findOne(filter).populate({ path: 'owner', model: 'User', select: 'name' })
    if (!unit) return invalid()
    const lease = unit.leases.find(l => l.inviteHash === match.inviteHash)
    res.json({
      name: unit.name, unit: unit.unit, address: unit.address, landlord: unit.owner.name,
      start: lease.start, end: lease.end, rent: lease.rent,
    })
  })

  router.post('/requests', async (req, res) => {
    const { leaseId, title, description, priority } = req.body
    if (typeof leaseId !== 'string' || !/^[a-f0-9]{24}$/.test(leaseId) ||
      typeof title !== 'string' || !title.trim() || title.length > 100 ||
      typeof description !== 'string' || !description.trim() || description.length > 1000 ||
      !['Low', 'Normal', 'Urgent'].includes(priority)) {
      return res.status(400).json({ error: 'Enter a title, description and valid priority.' })
    }
    const month = new Date().toLocaleDateString('sv-SE').slice(0, 7)
    const unit = await Property.findOne({
      archived: false,
      leases: { $elemMatch: { tenantId: req.user._id, _id: leaseId, start: { $lte: month },
        $or: [{ end: '' }, { end: null }, { end: { $gte: month } }] } },
    })
    if (!unit) return res.status(403).json({ error: 'You need an active lease for this request.' })
    unit.repairs.push({ leaseId, title: title.trim(), description: description.trim(), priority, status: 'Open' })
    await unit.save()
    res.status(201).json({ rentals: await rentalsFor(Property, req.user) })
  })
  return router
}
