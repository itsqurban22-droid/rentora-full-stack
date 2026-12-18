import { Router } from 'express'

const fields = 'name email role createdAt suspended accessHistory'

export async function administration(User, Property) {
  const [users, units] = await Promise.all([
    User.find().select(fields).sort({ createdAt: -1 }).lean(),
    Property.aggregate([{ $project: {
      owner: 1, name: 1, unit: 1, archived: 1,
      linked: { $size: { $filter: { input: '$leases', as: 'l', cond: { $ifNull: ['$$l.tenantId', false] } } } },
      requests: { $map: { input: '$repairs', as: 'r', in: {
        _id: '$$r._id', status: '$$r.status', priority: '$$r.priority', createdAt: '$$r.createdAt',
      } } },
    } }]),
  ])
  return { users, units }
}

export function adminRoutes(User) {
  const router = Router()
  router.post('/access', async (req, res) => {
    const { id, suspended, reason } = req.body
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id) || typeof suspended !== 'boolean' ||
        typeof reason !== 'string' || !reason.trim() || reason.length > 200) {
      return res.status(400).json({ error: 'Choose a user and enter a reason of up to 200 characters.' })
    }
    const event = {
      action: suspended ? 'Suspended' : 'Restored', by: req.user.email, at: new Date(), reason: reason.trim(),
    }
    const user = await User.findOneAndUpdate({
      _id: id, role: { $in: ['tenant', 'landlord'] }, suspended: suspended ? { $ne: true } : true,
    }, {
      $set: { suspended, sessions: [] }, $unset: { resetHash: 1, resetExpires: 1 },
      $push: { accessHistory: { $each: [event], $slice: -20 } },
    }, { returnDocument: 'after' }).select(fields)
    if (!user) return res.status(409).json({ error: 'Access cannot be changed. Refresh the user list.' })
    res.json({ user })
  })
  return router
}
