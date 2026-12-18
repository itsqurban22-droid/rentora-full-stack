import { useState } from 'react'
import { ArrowRight, CalendarDays, Clock3, Download, House, KeyRound, Plus, ReceiptText, Wallet, Wrench } from 'lucide-react'
import { Workspace, Badge, Dialog, Stats } from '../../components/layouts/Workspace'
import { request } from '../../api/request'
import { active, dueDate, money, monthLabel, propertyName, shift, today } from '../landlord/ledger'
import apartments from '../../assets/branding/apartments.webp'

const pages = [
  ['#overview', 'Overview', House], ['#history', 'Rent history', ReceiptText],
  ['#maintenance', 'Maintenance', Wrench], ['#lease', 'My lease', KeyRound],
]

function ledger(rental) {
  const date = today()
  const current = date.slice(0, 7)
  const payments = new Map()
  for (const payment of rental.payments) {
    if (!payments.has(payment.month)) payments.set(payment.month, [])
    payments.get(payment.month).push(payment)
  }
  const latest = [current, ...payments.keys()].sort().at(-1)
  const months = []
  let next
  let balance = 0
  for (let month = rental.start; month <= (rental.end || '2099-12'); month = shift(month, 1)) {
    const receipts = payments.get(month) ?? []
    const paid = receipts.reduce((sum, p) => sum + (p.voidedAt ? 0 : p.amount), 0)
    const due = dueDate(month, rental.dueDay)
    const remaining = rental.rent - paid
    if (month <= current) balance += remaining
    if (!next && remaining && due >= date) next = due
    const status = !remaining ? 'Paid' : due < date ? 'Overdue' : paid ? 'Partial' : 'Unpaid'
    const row = { month, due, paid, remaining, status, receipts }
    if (month <= latest || due === next) months.push(row)
    if (month >= latest && next) break
  }
  return { months: months.reverse(), next, balance }
}

function History({ months }) {
  const [filter, setFilter] = useState('')
  const [status, setStatus] = useState('')
  const rows = months.filter(row => (!filter || filter === row.month) && (!status || status === row.status))
  return <>
    <div className="ld-filter">
      <select aria-label="Rent month" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All months</option>
        {months.map(row => <option key={row.month} value={row.month}>{monthLabel(row.month)}</option>)}
      </select>
      <select aria-label="Rent status" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">All statuses</option><option>Paid</option><option>Partial</option><option>Unpaid</option><option>Overdue</option>
      </select>
    </div>
    {!rows.length && <div className="ld-box ld-empty">No months match these filters.</div>}
    {rows.map(row => <section className="ld-box portal-list" key={row.month}>
      <div className="portal-row">
        <div><h2>{monthLabel(row.month)}</h2><small>Due {row.due}</small></div>
        <div><span>{money(row.paid)} paid</span><b>{money(row.remaining)} remaining</b><Badge>{row.status}</Badge></div>
      </div>
      {row.receipts.map(payment => <Receipt key={payment._id} payment={payment} />)}
    </section>)}
  </>
}

function Receipt({ payment }) {
  return <div className="portal-row">
    <div><b>{money(payment.amount)} · {payment.method}</b><small>{payment.date} · {monthLabel(payment.month)} rent</small></div>
    {payment.voidedAt ? <Badge>Voided</Badge> :
      <a className="ld-link" href={'/api/receipts/' + payment._id} download><Download size={16} />Download PDF</a>}
  </div>
}

function Maintenance({ rental, setAccount }) {
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canSubmit = !rental.archived && active(rental, today().slice(0, 7))
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const values = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const { rentals } = await request('tenant/requests', { ...values, leaseId: rental._id })
      setAccount(previous => ({ ...previous, rentals }))
      setShow(false)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  return <>
    <div className="ld-between">
      <p>{canSubmit ? 'Report an issue and follow your landlord’s response.' : 'Requests are available during the lease.'}</p>
      {canSubmit && <button className="button primary" onClick={() => { setError(''); setShow(true) }}><Plus />New request</button>}
    </div>
    {!rental.repairs.length && <div className="ld-box ld-empty">No requests for this lease.</div>}
    <div className="ld-grid">
      {[...rental.repairs].reverse().map(item => <article className="ld-box ld-unit" key={item._id}>
        <div className="ld-between"><Badge>{item.priority}</Badge><Badge>{item.status}</Badge></div>
        <h2>{item.title}</h2><small>Submitted {new Date(item.createdAt).toLocaleDateString()}</small>
        <p>{item.description}</p>
        {item.response && <div className="ld-unit-tenant"><strong>Landlord response</strong><p>{item.response}</p></div>}
      </article>)}
    </div>
    {show && <Dialog title="New maintenance request" busy={busy} onClose={() => setShow(false)}>
      <form onSubmit={submit}>
        <strong>{propertyName(rental)}</strong>
        <label>Request title<input name="title" required maxLength={100} /></label>
        <label>Description<textarea name="description" required maxLength={1000} /></label>
        <label>Priority<select name="priority" defaultValue="Normal"><option>Low</option><option>Normal</option><option>Urgent</option></select></label>
        {error && <div role="alert">{error}</div>}
        <button className="button primary" disabled={busy}>Submit request</button>
      </form>
    </Dialog>}
  </>
}

function Rental({ page, rental, setAccount }) {
  const { months, next, balance } = ledger(rental)
  const current = today().slice(0, 7)
  const currentMonth = months.find(row => row.month === current)
  const pending = rental.repairs.filter(item => item.status !== 'Resolved').length
  if (page === '#history') return <History months={months} />
  if (page === '#maintenance') return <Maintenance {...{ rental, setAccount }} />
  if (page === '#lease') return <div className="ld-grid">
    <section className="ld-box ld-unit">
      <span className="portal-kicker">Rental property</span><h2>{propertyName(rental)}</h2>
      <p>{rental.address}</p><strong>Landlord · {rental.landlord.name}</strong>
      <a className="ld-link" href={'mailto:' + rental.landlord.email}>{rental.landlord.email}</a>
    </section>
    <section className="ld-box ld-unit">
      <span className="portal-kicker">Lease terms</span>
      <h2>{money(rental.rent)} per month</h2>
      <p>First month · {monthLabel(rental.start)}</p><p>Last month · {rental.end ? monthLabel(rental.end) : 'Ongoing'}</p>
      <p>Due on day {rental.dueDay}, or the last day of shorter months.</p>
    </section>
  </div>

  return <>
    <Stats items={[
      ['Monthly rent', money(rental.rent), monthLabel(current), Wallet, '#lease'],
      ['Outstanding', money(balance), 'Through this month', Clock3, '#history'],
      ['Next due date', next || '—', next ? 'Next unpaid due date' : 'No upcoming charges', CalendarDays, '#history'],
      ['Open requests', pending, 'Including in progress', Wrench, '#maintenance'],
    ]} />
    <section className="ld-box ld-welcome">
      <img src={apartments} alt="" />
      <div>
        <span className="eyebrow"><House size={16} />{active(rental, current) ? 'Current rental' : rental.start > current ? 'Upcoming rental' : 'Past rental'}</span>
        <h2>{propertyName(rental)}</h2><p>{rental.address}<br />Landlord · {rental.landlord.name}</p>
        <a className="button primary" href="#lease">View lease <ArrowRight /></a>
      </div>
    </section>
    <div className="ld-panes">
      <section className="ld-box portal-list">
        <div className="portal-row"><h2>Recent payments</h2><a href="#history" className="ld-link">Rent history</a></div>
        {[...rental.payments].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 3).map(p => <Receipt key={p._id} payment={p} />)}
        {!rental.payments.length && <p className="ld-empty">No payments recorded yet.</p>}
      </section>
      <section className="ld-box ld-unit">
        <div className="ld-between"><h2>This month</h2>{currentMonth && <Badge>{currentMonth.status}</Badge>}</div>
        {currentMonth ? <><p>{money(currentMonth.paid)} paid · {money(currentMonth.remaining)} remaining</p><p>Due {currentMonth.due}</p></> :
          <p>No rent scheduled this month.</p>}
        <a className="ld-link" href="#maintenance">Maintenance requests <ArrowRight size={16} /></a>
      </section>
    </div>
  </>
}

export default function Tenant({ user, rentals, setAccount }) {
  const [selected, setSelected] = useState('')
  const rental = rentals.find(r => r._id === selected) ?? rentals.find(r => active(r, today().slice(0, 7))) ?? rentals[0]
  const actions = rentals.length > 1 && <select aria-label="Choose lease" value={rental._id} onChange={event => setSelected(event.target.value)}>
    {rentals.map(r => <option key={r._id} value={r._id}>{propertyName(r)} · {r.start}</option>)}
  </select>
  return <Workspace {...{ user, pages, actions }}>
    {page => rental ? <Rental key={rental._id} {...{ page, rental, setAccount }} /> :
      <section className="ld-box ld-welcome">
        <img src={apartments} alt="" />
        <div><span className="eyebrow"><KeyRound size={16} />Tenant account</span>
          <h2>Connect your rental</h2>
          <p>Ask your landlord to invite {user.email}. Open the private link and accept the lease to see rent, receipts and maintenance requests here.</p>
          <button className="button primary" onClick={() => location.reload()}>Refresh leases</button>
        </div>
      </section>}
  </Workspace>
}
