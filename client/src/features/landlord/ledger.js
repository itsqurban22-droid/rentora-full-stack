const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = cents => currency.format(cents / 100)
export const today = () => new Date().toLocaleDateString('sv-SE')
export const propertyName = p => [p.name, p.unit].filter(Boolean).join(' · ')
export const active = (lease, period) => lease.start <= period && (!lease.end || lease.end >= period)
export const monthLabel = (month, short = false) => new Date(month + '-01T12:00').toLocaleDateString('en-US',
  short ? { month: 'short' } : { month: 'long', year: 'numeric' })
export function shift(month, offset) {
  const date = new Date(month + '-01T12:00Z')
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}

export function dueDate(period, dueDay) {
  const lastDay = new Date(shift(period, 1) + '-01T12:00')
  lastDay.setDate(0)
  return period + '-' + String(Math.min(lastDay.getDate(), dueDay)).padStart(2, '0')
}

export function monthlyRent(properties, period) {
  const rows = []
  for (const property of properties) {
    const lease = property.leases.find(item => active(item, period))
    if (!lease) continue
    const due = dueDate(period, lease.dueDay)
    const paid = property.payments.reduce((sum, payment) =>
      payment.leaseId === lease._id && payment.month === period && !payment.voidedAt ? sum + payment.amount : sum, 0)
    const balance = lease.rent - paid
    const status = !balance ? 'Paid' : due < today() ? 'Overdue' : paid ? 'Partial' : 'Pending'
    rows.push({ property, lease, paid, balance, due, status })
  }
  return rows.sort((a, b) => Number(!a.balance) - Number(!b.balance) || a.due.localeCompare(b.due))
}

export function totals(rows) {
  const collected = rows.reduce((sum, row) => sum + row.paid, 0)
  const outstanding = rows.reduce((sum, row) => sum + row.balance, 0)
  return { collected, outstanding, expected: collected + outstanding }
}
