import { useLayoutEffect, useRef, useState } from 'react'
import { Printer, X } from 'lucide-react'
import { request } from '../../api/request'
import { money, monthLabel, propertyName, today } from './ledger'

const titles = {
  create: 'Add property', edit: 'Edit property', lease: 'Add tenant', repair: 'New request',
  payment: 'Record payment', void: 'Void payment', archive: 'Archive property',
  restore: 'Restore property', receipt: 'Rent receipt',
  invite: 'Invite tenant', revoke: 'Revoke access', delivery: 'Tenant invitation',
}

function PropertyFields({ property }) {
  return <>
    <p>Add one record per rentable unit. Use the same address for units in one building.</p>
    <label>Property name<input name="name" defaultValue={property?.name} maxLength={80} placeholder="Oak House" required /></label>
    <label>Street address and city<input name="address" defaultValue={property?.address} maxLength={180} placeholder="24 Oak Street, Austin" required /></label>
    <label>Unit (optional)<input name="unit" defaultValue={property?.unit} maxLength={40} placeholder="4B" /></label>
  </>
}

function LeaseFields({ lease, period }) {
  return <>
    <label>Tenant name<input name="name" required maxLength={80} defaultValue={lease?.name} /></label>
    <div className="ld-pair">
      <label>Email address<input type="email" name="email" maxLength={254} required defaultValue={lease?.email} /></label>
      <label>Phone (optional)<input type="tel" name="phone" maxLength={30} defaultValue={lease?.phone} /></label>
    </div>
    <div className="ld-pair">
      <label>Monthly rent ($)<input name="rent" required type="number" step="0.01" min="0.01" max="999999999.99"
        defaultValue={lease && (lease.rent / 100).toFixed(2)} /></label>
      <label>Due day of month<input type="number" min="1" max="31" name="dueDay" required defaultValue={lease?.dueDay ?? 1} /></label>
    </div>
    <div className="ld-pair">
      <label>First month<input type="month" name="start" required defaultValue={lease?.start ?? period} min="2000-01" max="2099-12" /></label>
      <label>Last month (optional)<input type="month" name="end" defaultValue={lease?.end} min="2000-01" max="2099-12" /></label>
    </div>
    <p>Rent applies to full months, including the last month. Leave it blank for an ongoing lease. Short months use the last available day.</p>
  </>
}

function RepairFields({ repair }) {
  return <>
    <label>Request title<input name="title" readOnly={!!repair?.leaseId} maxLength={100} required defaultValue={repair?.title} placeholder="Leaking kitchen faucet" /></label>
    <label>Description<textarea name="description" readOnly={!!repair?.leaseId} maxLength={1000} defaultValue={repair?.description} /></label>
    <div className="ld-pair">
      <label>Priority<select name="priority" defaultValue={repair?.priority ?? 'Normal'}>
        <option>Low</option><option>Normal</option><option>Urgent</option>
      </select></label>
      <label>Status<select name="status" defaultValue={repair?.status}>
        <option>Open</option><option>In progress</option><option>Resolved</option>
      </select></label>
    </div>
    <label>Work notes<textarea name="notes" maxLength={1000} defaultValue={repair?.notes} /></label>
    {repair?.leaseId && <>
      <small>Work notes are private. Only the response below is shared.</small>
      <label>Response to tenant<textarea name="response" maxLength={1000} defaultValue={repair.response} /></label>
    </>}
  </>
}

function PaymentFields({ row, period }) {
  const date = today()
  return <>
    <p>{row.lease.name} · {monthLabel(period)}<br />Outstanding balance <strong>{money(row.balance)}</strong></p>
    <div className="ld-pair">
      <label>Amount received ($)<input type="number" name="amount" step="0.01" min="0.01" max={row.balance / 100}
        defaultValue={(row.balance / 100).toFixed(2)} required /></label>
      <label>Date received<input type="date" name="date" min="2000-01-01" max={date} defaultValue={date} required /></label>
    </div>
    <label>Payment method<select name="method"><option>Bank transfer</option><option>Cash</option><option>Check</option><option>Other</option></select></label>
    <label>Reference (optional)<input name="reference" maxLength={100} /></label>
    <p>Only enter money you already received. This record does not transfer funds.</p>
  </>
}

function Receipt({ payment, onVoid, archived }) {
  const items = [
    ['Receipt ID', payment._id], ['Landlord', payment.landlord], ['Tenant', payment.payer],
    ['Property', payment.property], ['Address', payment.address], ['Rent month', monthLabel(payment.month)],
    ['Date received', payment.date], ['Method', payment.method], ['Reference', payment.reference],
    ['Void reason', payment.voidReason],
  ]
  return <>
    <div className="ld-receipt">
      <strong>{payment.voidedAt ? 'VOID · ' : ''}{money(payment.amount)}</strong>
      <dl>{items.filter(([, value]) => value).map(([key, value]) =>
        <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="ld-controls">
      {!archived && !payment.voidedAt && <button className="ld-danger" onClick={onVoid}>Void payment</button>}
      {!payment.voidedAt && <a className="ld-link" download href={'/api/receipts/' + payment._id}>Download PDF</a>}
      <button className="button primary" onClick={() => window.print()}><Printer /> Print receipt</button>
    </div>
  </>
}

export default function Editor({ edit, properties, period, onClose, onSaved, onVoid }) {
  const { action, property, lease, repair, row, payment } = edit
  const [selected, setSelected] = useState(property?._id ?? properties[0]?._id)
  const target = property || properties.find(item => item._id === selected)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef(null)
  const title = action === 'lease' && lease ? 'Edit lease' : repair ? 'Update request' : titles[action]
  const confirm = ['archive', 'restore', 'void', 'invite', 'revoke'].includes(action)
  useLayoutEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const body = Object.fromEntries(new FormData(event.currentTarget))
    const creating = action === 'create'
    try {
      const path = creating ? '' : '/' + target._id + '/' + action
      const result = await request('landlord/properties' + path, {
        ...body, version: target?.__v, leaseId: row?.lease._id ?? lease?._id,
        repairId: repair?._id, paymentId: payment?._id, month: period,
      })
      onSaved(result.property, action, result)
    } catch (err) {
      if (err.status === 401) location.replace('/login')
      else setError(err.status ? err.message : 'Unable to save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="ld-dialog" aria-labelledby="ld-dialog-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
      <div className="ld-dialog-body">
        <div className="ld-between"><h2 id="ld-dialog-title">{title}</h2>
          <button className="icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X /></button>
        </div>
        {action === 'delivery' ? <div className="ld-unit">
          {edit.result.link ? <>
            <p>Local delivery is enabled. Share this private link only with {lease.email}. The link expires in 72 hours.</p>
            <label>Invitation link<input readOnly value={edit.result.link} onFocus={event => event.target.select()} /></label>
            <button className="button primary" onClick={async event => {
              const button = event.currentTarget
              try { await navigator.clipboard.writeText(edit.result.link); button.textContent = 'Copied' }
              catch { setError('Select and copy the link above.') }
            }}>Copy link</button>
            {error && <p role="alert">{error}</p>}
          </> : <p>{edit.result.sent ? 'Invitation sent to ' + lease.email + '.' : 'Email delivery failed. Check SMTP and try again.'}</p>}
        </div> : action === 'receipt'
          ? <Receipt payment={payment} onVoid={onVoid} archived={property.archived} />
          : <form onSubmit={submit}>
            {property && action !== 'edit' && <strong>{propertyName(property)}</strong>}
            {!property && ['lease', 'repair'].includes(action) &&
              <label>Property<select required value={selected || ''} onChange={event => setSelected(event.target.value)}>
                {properties.map(p => <option key={p._id} value={p._id}>{propertyName(p)} · {p.address}</option>)}
              </select></label>}
            {['create', 'edit'].includes(action) && <PropertyFields property={property} />}
            {action === 'lease' && <LeaseFields lease={lease} period={period} />}
            {action === 'invite' && <p>Create a 72-hour invitation for {lease.email}? It replaces any earlier link. Once accepted, the tenant can view this lease, rent history and receipts.</p>}
            {action === 'revoke' && <p>Remove access to this lease for {lease.email} and invalidate any pending invitation? The rental records will be kept.</p>}
            {action === 'repair' && <RepairFields repair={repair} />}
            {action === 'payment' && <PaymentFields row={row} period={period} />}
            {action === 'void' && <>
              <p>Remove {money(payment.amount)} from the rent collected for {monthLabel(payment.month)}? The receipt will remain marked void. This cannot be undone.</p>
              <label>Reason<input name="reason" required maxLength={200} /></label>
            </>}
            {action === 'archive' && <p>Remove this unit from active properties? Lease, payment and maintenance history will be preserved.</p>}
            {action === 'restore' && <p>Return this unit to active properties?</p>}
            {error && <div role="alert">{error}</div>}
            <div className="ld-controls">
              <button type="button" className="button secondary" disabled={busy} onClick={onClose}>Cancel</button>
              <button className="button primary" disabled={busy}>{busy ? 'Saving…' : confirm || action === 'payment' ? title : 'Save ' + (
                action === 'lease' ? 'lease' : action === 'repair' ? 'request' : 'property')}</button>
            </div>
          </form>}
      </div>
    </dialog>
  )
}
