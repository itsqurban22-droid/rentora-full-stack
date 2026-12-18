import { Router } from 'express'
import { normalizeEmail } from '../users/user.js'
import { publicProperty } from './property.js'
import { randomBytes } from 'node:crypto'
import { digest } from '../auth/recovery.js'

class InputError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function field(value, label, length, optional = false) {
  if (optional && value == null) return ''
  if (typeof value !== 'string' || (!optional && !value.trim()) || value.trim().length > length) {
    throw new InputError('Check ' + label + ' (up to ' + length + ' characters).')
  }
  return value.trim()
}

function choice(value, options, label) {
  if (!options.includes(value)) throw new InputError('Select a valid ' + label + '.')
  return value
}

function month(value) {
  if (typeof value !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(value)) {
    throw new InputError('Choose a month between 2000 and 2099.')
  }
  return value
}

function cents(value) {
  if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value) || !Number(value)) {
    throw new InputError('Enter a positive amount with up to two decimal places.')
  }
  return Math.round(Number(value) * 100)
}

function find(items, id) {
  const item = items.find(entry => entry.id === id)
  if (!item) throw new InputError('Record not found.', 404)
  return item
}

function propertyFields(data) {
  const name = field(data.name, 'the property name', 80)
  const address = field(data.address, 'the address', 180)
  const unit = field(data.unit, 'the unit', 40, true)
  const key = JSON.stringify([address, unit].map(part => part.toLowerCase().replace(/\s+/g, ' ')))
  return { name, address, unit, key }
}

function saveLease(property, data) {
  const lease = data.leaseId ? find(property.leases, data.leaseId) : null
  const email = normalizeEmail(data.email)
  if (!email) throw new InputError('Enter a valid tenant email address.')
  const phone = field(data.phone, 'the phone number', 30, true)
  if (phone && !/^[+\d][\d ()-]{5,29}$/.test(phone)) throw new InputError('Enter a valid phone number.')
  const start = month(data.start)
  const end = data.end ? month(data.end) : ''
  if (end && end < start) throw new InputError('The last month cannot precede the first month.')
  const dueDay = Number(data.dueDay)
  if (!['string', 'number'].includes(typeof data.dueDay) || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new InputError('The due day must be between 1 and 31.')
  }
  const rent = cents(data.rent)
  const overlaps = property.leases.some(item => item !== lease &&
    (!item.end || start <= item.end) && (!end || item.start <= end))
  if (overlaps) throw new InputError('This unit already has a lease in that period. Check the first and last months.', 409)
  if (lease) {
    if (lease.email !== email) {
      if (lease.tenantId || lease.linkedAt || property.payments.some(p => String(p.leaseId) === lease.id)) {
        throw new InputError('This lease has linked records. Create a new lease for a different tenant.')
      }
      lease.inviteHash = lease.inviteExpires = undefined
    }
    const records = property.payments.filter(p => String(p.leaseId) === lease.id && !p.voidedAt)
    if (records.some(p => p.month < start || (end && p.month > end))) {
      throw new InputError('The lease must cover all months with payments.')
    }
    if (records.length && lease.rent !== rent) {
      throw new InputError('Rent is locked after a payment. End this lease and add a new one for the new rate.')
    }
  }
  const values = { name: field(data.name, 'the tenant name', 80), email, phone, start, end, dueDay, rent }
  if (lease) lease.set(values)
  else property.leases.push(values)
}

function recordPayment(property, data, user) {
  const lease = find(property.leases, data.leaseId)
  const period = month(data.month)
  if (period < lease.start || (lease.end && period > lease.end)) throw new InputError('Month outside the lease.')
  const amount = cents(data.amount)
  const paid = property.payments.filter(p => String(p.leaseId) === lease.id && p.month === period && !p.voidedAt)
    .reduce((total, p) => total + p.amount, 0)
  if (paid + amount > lease.rent) throw new InputError('Payment exceeds the outstanding rent.', 409)
  const date = field(data.date, 'the payment date', 10)
  const parsed = new Date(date + 'T00:00:00Z')
  if (!/^20\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(+parsed) ||
    parsed.toISOString().slice(0, 10) !== date || date > new Date().toLocaleDateString('sv-SE')) {
    throw new InputError('Use a valid payment date no later than today.')
  }
  property.payments.push({
    leaseId: lease._id, month: period, amount, date,
    method: choice(data.method, ['Cash', 'Bank transfer', 'Check', 'Other'], 'payment method'),
    reference: field(data.reference, 'the reference', 100, true),
    payer: lease.name, landlord: user.name, address: property.address,
    property: [property.name, property.unit].filter(Boolean).join(' · '),
  })
}

function saveRepair(property, data) {
  const values = {
    title: field(data.title, 'the request title', 100),
    description: field(data.description, 'the description', 1000, true),
    priority: choice(data.priority, ['Low', 'Normal', 'Urgent'], 'priority'),
    status: choice(data.status, ['Open', 'In progress', 'Resolved'], 'status'),
    notes: field(data.notes, 'the work notes', 1000, true),
  }
  if (data.repairId) {
    const repair = find(property.repairs, data.repairId)
    if (repair.leaseId) {
      values.title = repair.title
      values.description = repair.description
      values.response = field(data.response, 'the tenant response', 1000, true)
    }
    repair.set(values)
  }
  else property.repairs.push(values)
}

export function landlordRoutes(Property, config, invite) {
  const routes = Router()
  routes.post('/properties', async (req, res) => {
    const property = await Property.create({ owner: req.user._id, ...propertyFields(req.body) })
    res.status(201).json({ property: publicProperty(property) })
  })

  routes.post('/properties/:id/:action', async (req, res) => {
    const { id, action } = req.params
    const data = req.body
    let invitation
    const property = /^[a-f0-9]{24}$/.test(id) && await Property.findOne({ _id: id, owner: req.user._id })
    if (!property) throw new InputError('Property not found.', 404)
    if (property.__v !== data.version) throw new InputError('This property changed. Reload before saving.', 409)
    if (property.archived && !['restore', 'revoke'].includes(action)) throw new InputError('Restore this property before editing it.')
    switch (action) {
      case 'edit':
        property.set(propertyFields(data))
        break
      case 'lease':
        saveLease(property, data)
        break
      case 'invite': {
        const lease = find(property.leases, data.leaseId)
        if (lease.tenantId) throw new InputError('This lease is already linked.')
        const token = randomBytes(32).toString('hex')
        lease.inviteHash = digest(token)
        lease.inviteExpires = new Date(Date.now() + 72 * 3600000)
        invitation = { email: lease.email, url: config.origin + '/invite#' + token }
        break
      }
      case 'revoke': {
        const lease = find(property.leases, data.leaseId)
        lease.tenantId = lease.inviteHash = lease.inviteExpires = undefined
        break
      }
      case 'payment':
        recordPayment(property, data, req.user)
        break
      case 'void': {
        const payment = find(property.payments, data.paymentId)
        if (payment.voidedAt) throw new InputError('Payment already voided.')
        payment.voidReason = field(data.reason, 'the reason', 200)
        payment.voidedAt = new Date()
        break
      }
      case 'repair':
        saveRepair(property, data)
        break
      case 'archive': {
        const current = new Date().toLocaleDateString('sv-SE').slice(0, 7)
        if (property.leases.some(lease => !lease.end || lease.end >= current)) {
          throw new InputError('End current and upcoming leases before archiving this property.')
        }
        if (property.repairs.some(item => item.status !== 'Resolved')) {
          throw new InputError('Resolve outstanding maintenance requests before archiving.')
        }
        property.archived = true
        for (const lease of property.leases) lease.inviteHash = lease.inviteExpires = undefined
        break
      }
      case 'restore':
        property.archived = false
        break
      default: throw new InputError('Unknown action.', 404)
    }
    await property.save()
    const result = { property: publicProperty(property) }
    if (invitation) {
      if (invite) {
        try {
          await invite(invitation.email, invitation.url)
          result.sent = true
        } catch {
          result.sent = false
        }
      } else if (!config.production) result.link = invitation.url
    }
    res.json(result)
  })

  routes.use((error, req, res, next) => {
    if (error instanceof InputError) return res.status(error.status).json({ error: error.message })
    if (error.code === 11000) return res.status(409).json({ error: 'That address and unit already exist. Check archived properties too.' })
    if (error.name === 'VersionError') return res.status(409).json({ error: 'This property changed. Reload before saving.' })
    next(error)
  })
  return routes
}
