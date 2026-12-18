import { Schema } from 'mongoose'

const lease = new Schema({
  name: String, email: String, phone: String,
  start: String, end: String, dueDay: Number, rent: Number,
  tenantId: Schema.Types.ObjectId, inviteHash: String, inviteExpires: Date,
  linkedAt: Date,
})

const payment = new Schema({
  leaseId: Schema.Types.ObjectId,
  month: String, amount: Number, date: String, method: String, reference: String,
  // Preserve the receipt even if contact or address details change later.
  payer: String, property: String, address: String, landlord: String,
  voidReason: String, voidedAt: Date,
}, { timestamps: true })

const repair = new Schema({
  title: String, description: String, priority: String, status: String, notes: String,
  leaseId: Schema.Types.ObjectId, response: String,
}, { timestamps: true })

// One independently rentable unit per document. A versioned save makes the
// balance check and payment append atomic, including on standalone MongoDB.
export const propertySchema = new Schema({
  owner: { type: Schema.Types.ObjectId, required: true, immutable: true },
  name: String, address: String, unit: String, key: String,
  archived: { type: Boolean, default: false },
  leases: [lease], payments: [payment], repairs: [repair],
}, { timestamps: true, optimisticConcurrency: true })
propertySchema.index({ owner: 1, key: 1 }, { unique: true })
propertySchema.index({ 'leases.tenantId': 1 })
propertySchema.index({ 'leases.inviteHash': 1 })
propertySchema.index({ 'payments._id': 1 })

export function publicProperty(doc) {
  const { owner, key, ...fields } = doc.toObject()
  fields.leases = fields.leases.map(({ tenantId, inviteHash, ...lease }) => ({
    ...lease, linked: Boolean(tenantId),
  }))
  return fields
}
