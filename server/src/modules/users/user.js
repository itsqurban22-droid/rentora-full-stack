import mongoose from 'mongoose'
import isEmail from 'validator/lib/isEmail.js'

export const roles = ['landlord', 'tenant', 'admin']
export const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  role: { type: String, enum: roles, required: true },
  suspended: { type: Boolean, default: false },
  accessHistory: [{ action: String, by: String, reason: String, at: Date }],
  passwordHash: { type: String, required: true, select: false },
  sessions: { type: [String], select: false },
  resetHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
}, { timestamps: true })

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && isEmail(email) ? email : null
}

export function validPassword(value) {
  return typeof value === 'string' && value.trim().length >= 12 && Buffer.byteLength(value) <= 72
}

export function publicUser({ name, email, role }) {
  return { name, email, role }
}
