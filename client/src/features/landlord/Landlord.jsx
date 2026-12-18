import { useEffect, useState } from 'react'
import {
  ArrowRight, Building2, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, CircleDollarSign,
  Clock3, House, LayoutDashboard, LogOut, MapPin, Plus, ReceiptText, Search, UsersRound, Wallet, Wrench,
} from 'lucide-react'
import { Brand } from '../landing/LandingPage'
import { request } from '../../api/request'
import apartments from '../../assets/branding/apartments.webp'
import Editor from './Editor'
import { active, money, monthlyRent, monthLabel, propertyName, shift, today, totals } from './ledger'
import './landlord.css'

const pages = [
  ['Overview', LayoutDashboard], ['Properties', Building2], ['Tenants', UsersRound],
  ['Rent tracker', Wallet], ['Payments', ReceiptText], ['Maintenance', Wrench],
]
const slug = name => name.toLowerCase().replace(' ', '-')
const currentPage = () => pages.find(([name]) => slug(name) === location.hash.slice(1))?.[0] ?? 'Overview'
const isMatch = (query, ...fields) => fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
const newest = (a, b) => b.createdAt.localeCompare(a.createdAt)

function Status({ children }) {
  return <span className={'ld-status ' + slug(children)}>{children}</span>
}

function MonthSelector({ period, change }) {
  return <div className="ld-month">
    <button aria-label="Previous month" disabled={period === '2000-01'} onClick={() => change(shift(period, -1))}><ChevronLeft /></button>
    <label><CalendarDays size={16} />{monthLabel(period)}
      <input aria-label="Rent month" type="month" value={period} min="2000-01" max="2099-12"
        onChange={event => { if (event.target.validity.valid && event.target.value) change(event.target.value) }} />
    </label>
    <button aria-label="Next month" disabled={period === '2099-12'} onClick={() => change(shift(period, 1))}><ChevronRight /></button>
  </div>
}

function Chart({ properties, period, change }) {
  const points = Array.from({ length: 6 }, (_, i) => {
    const month = shift(period, i - 5)
    return { month, ...totals(monthlyRent(properties, month)) }
  }).filter(point => point.month >= '2000-01')
  const max = Math.max(1, ...points.map(point => point.expected))
  return <section className="ld-box ld-chart">
    <div className="ld-between"><h2>Rent collection</h2><div className="ld-legend"><span>Collected</span><span>Outstanding</span></div></div>
    <div className="ld-bars">
      {points.map(({ month, expected, collected, outstanding }) => (
        <button key={month} onClick={() => change(month)}
          title={monthLabel(month) + ' · ' + money(collected) + ' collected · ' + money(outstanding) + ' outstanding'}>
          <span>{expected ? money(collected).replace(/\.00$/, '') : '—'}</span>
          <i style={{ height: 105 * expected / max + 'px' }}><b style={{ height: (expected ? collected / expected * 100 : 0) + '%' }} /></i>
          <strong>{monthLabel(month, true)}</strong>
        </button>
      ))}
    </div>
  </section>
}

function RentTable({ rows, open }) {
  return <div className="ld-scroll"><table>
    <thead><tr>{['Tenant', 'Due date', 'Monthly rent', 'Collected', 'Balance', 'Status', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.lease._id}>
      <td><b>{row.lease.name}</b><small>{propertyName(row.property)}</small></td>
      <td>{row.due}</td><td>{money(row.lease.rent)}</td><td>{money(row.paid)}</td>
      <td><b>{money(row.balance)}</b></td><td><Status>{row.status}</Status></td>
      <td>{row.property.archived ? 'Archived' : row.balance
        ? <button className="ld-link" onClick={() => open({ action: 'payment', property: row.property, row })}>Record payment</button>
        : <a className="ld-link" href="#payments">Payments</a>}</td>
    </tr>)}</tbody>
  </table></div>
}

function Overview({ user, properties, period, change, rows, open, repairs }) {
  const openRepairs = repairs.filter(r => r.status !== 'Resolved')
  const { collected, outstanding, expected } = totals(rows)
  const units = properties.filter(p => !p.archived)
  const occupied = rows.filter(row => !row.property.archived).length
  const stats = [
    ['Active units', units.length, occupied + ' occupied', Building2, 'properties'],
    ['Rent collected', money(collected), 'of ' + money(expected) + ' expected', CircleDollarSign, 'rent-tracker'],
    ['Outstanding', money(outstanding), rows.filter(r => r.status === 'Overdue').length + ' overdue', Clock3, 'rent-tracker'],
    ['Open repairs', openRepairs.length, openRepairs.filter(r => r.priority === 'Urgent').length + ' urgent', Wrench, 'maintenance'],
  ]
  return <>
    <div className="ld-stats">
      {stats.map(([name, value, caption, Icon, path]) => <a className="ld-box" key={name} href={'#' + path}>
        <div><span><Icon size={19} /></span>{name}</div><strong>{value}</strong><small>{caption}</small>
      </a>)}
    </div>
    {!properties.length
      ? <section className="ld-box ld-welcome">
        <img src={apartments} alt="" />
        <div>
          <span className="eyebrow"><House size={16} /> Getting started</span>
          <h2>Welcome, {user.name.split(' ')[0]}.</h2>
          <p>Add your first property, then enter your tenant’s lease to start tracking monthly rent.</p>
          <button className="button primary" onClick={() => open({ action: 'create' })}>Add your first property <ArrowRight /></button>
        </div>
      </section>
      : <div className="ld-panes">
        <Chart {...{ properties, period, change }} />
        <section className="ld-box ld-repairs">
          <div className="ld-between"><h2>Maintenance</h2><a className="ld-link" href="#maintenance">View all</a></div>
          {openRepairs.length ? openRepairs.slice(0, 3).map(repair =>
            <button key={repair._id} onClick={() => open({ action: 'repair', property: repair.property, repair })}>
              <span><b>{repair.title}</b><small>{propertyName(repair.property)}</small></span>
              <Status>{repair.priority}</Status>
            </button>) : <div className="ld-empty"><CheckCircle2 /><p>No open requests</p>
              {!!units.length && <button className="ld-link" onClick={() => open({ action: 'repair' })}>New request</button>}
            </div>}
        </section>
      </div>}
    <section className="ld-box ld-table-box">
      <div className="ld-between"><h2>Monthly rent</h2><a className="ld-link" href="#rent-tracker">View rent tracker <ArrowRight size={15} /></a></div>
      {!!rows.length ? <RentTable rows={rows.slice(0, 5)} open={open} />
        : <div className="ld-empty"><p>No rent scheduled for {monthLabel(period)}.</p>
          {!!units.length && <button className="ld-link" onClick={() => open({ action: 'lease' })}>Add tenant</button>}
        </div>}
    </section>
  </>
}

function PropertyCard({ property, period, open }) {
  const lease = property.leases.find(item => active(item, period))
  const archived = property.archived
  return <article className="ld-box ld-unit">
    <div className="ld-between"><span className="ld-unit-icon"><Building2 /></span><Status>{archived ? 'Archived' : lease ? 'Occupied' : 'Vacant'}</Status></div>
    <h2>{propertyName(property)}</h2>
    <p><MapPin size={15} /> {property.address}</p>
    <div className="ld-unit-tenant">{lease ? <><strong>{lease.name}</strong><span>{money(lease.rent)} / month</span></> : 'No lease this month'}</div>
    <div className="ld-between">
      {archived ? <button className="ld-link" onClick={() => open({ action: 'restore', property })}>Restore</button> : <>
        <button className="ld-link" onClick={() => open({ action: 'edit', property })}>Edit property</button>
        <button className="ld-link" onClick={() => open({ action: 'lease', property, lease })}>{lease ? 'Edit lease' : 'Add tenant'}</button>
        <button onClick={() => open({ action: 'archive', property })}>Archive</button>
      </>}
    </div>
  </article>
}

function Records({ page, properties, period, rows, repairs, open }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const match = (p, ...fields) => isMatch(query, propertyName(p), p.address, ...fields)
  const include = status => !filter || status === filter
  const options = {
    Properties: ['Occupied', 'Vacant', 'Archived'],
    Tenants: ['Active', 'Upcoming', 'Ended'],
    'Rent tracker': ['Paid', 'Partial', 'Overdue', 'Pending'],
    Payments: ['Recorded', 'Voided'],
    Maintenance: ['Open', 'In progress', 'Resolved'],
  }
  let content
  if (page === 'Properties') {
    const items = properties.filter(p => match(p) && include(p.archived ? 'Archived' :
      p.leases.some(lease => active(lease, period)) ? 'Occupied' : 'Vacant'))
    if (items.length) content = <div className="ld-grid">
      {items.map(p => <PropertyCard key={p._id} property={p} {...{ period, open }} />)}
    </div>
  } else if (page === 'Rent tracker') {
    const items = rows.filter(r => include(r.status) && match(r.property, r.lease.name, r.lease.email))
    if (items.length) content = <div className="ld-box"><RentTable rows={items} open={open} /></div>
  } else if (page === 'Tenants') {
    const items = properties.flatMap(property => property.leases.map(lease => ({
      ...lease, property, status: active(lease, period) ? 'Active' : lease.start > period ? 'Upcoming' : 'Ended',
    }))).filter(l => include(l.status) && match(l.property, l.name, l.email, l.phone))
    if (items.length) content = <div className="ld-grid">
      {items.map(lease => <article className="ld-box ld-unit" key={lease._id}>
        <div className="ld-between"><h2>{lease.name}</h2><Status>{lease.status}</Status></div>
        <p>{propertyName(lease.property)}</p>
        <div className="ld-unit-tenant"><strong>{lease.email}</strong>{lease.phone && <span>{lease.phone}</span>}</div>
        <p>{lease.start} – {lease.end || 'Ongoing'}</p>
        <p>{money(lease.rent)} / month · Due day {lease.dueDay}</p>
        <small>{lease.linked ? 'Tenant connected' : new Date(lease.inviteExpires) > new Date() ? 'Invitation pending' : 'No tenant access'}</small>
        <div className="ld-between">
          {!lease.property.archived && <button className="ld-link" onClick={() => open({ action: 'lease', lease, property: lease.property })}>Edit lease</button>}
          {!lease.linked && !lease.property.archived && <button className="ld-link" onClick={() => open({ action: 'invite', lease, property: lease.property })}>Invite tenant</button>}
          {(lease.linked || lease.inviteExpires) && <button className="ld-danger" onClick={() => open({ action: 'revoke', lease, property: lease.property })}>Revoke access</button>}
        </div>
      </article>)}
    </div>
  } else if (page === 'Payments') {
    const items = properties.flatMap(property => property.payments.map(payment => ({ ...payment, unit: property })))
      .filter(p => include(p.voidedAt ? 'Voided' : 'Recorded') && match(p.unit, p.payer, p.reference, p.month, p._id, p.property))
      .sort(newest)
    if (items.length) content = <div className="ld-box ld-scroll"><table>
      <thead><tr>{['Tenant', 'Rent month', 'Received', 'Method', 'Amount', 'Status', 'Receipt'].map(text => <th key={text}>{text}</th>)}</tr></thead>
      <tbody>{items.map(payment => <tr key={payment._id}>
        <td><b>{payment.payer}</b><small>{payment.property}</small></td><td>{monthLabel(payment.month)}</td>
        <td>{payment.date}</td><td>{payment.method}</td><td><b>{money(payment.amount)}</b></td>
        <td><Status>{payment.voidedAt ? 'Voided' : 'Recorded'}</Status></td>
        <td><button className="ld-link" onClick={() => open({ action: 'receipt', payment, property: payment.unit })}>View receipt</button></td>
      </tr>)}</tbody>
    </table></div>
  } else {
    const items = repairs.filter(r => include(r.status) && match(r.property, r.title, r.priority, r.notes, r.description))
    if (items.length) content = <div className="ld-grid">
      {items.map(repair => <article className="ld-box ld-unit" key={repair._id}>
        <div className="ld-between"><Status>{repair.priority}</Status><Status>{repair.status}</Status></div>
        <h2>{repair.title}</h2><p>{propertyName(repair.property)}</p>
        <small>Opened {new Date(repair.createdAt).toLocaleDateString()}</small>
        <p>{repair.description}</p>{repair.notes && <p>Notes · {repair.notes}</p>}
        {repair.leaseId && <small>From {repair.property.leases.find(l => l._id === repair.leaseId)?.name}</small>}
        {repair.response && <p>Response · {repair.response}</p>}
        {!repair.property.archived && <button className="ld-link" onClick={() => open({ action: 'repair', repair, property: repair.property })}>Update request</button>}
      </article>)}
    </div>
  }
  return <>
    <div className="ld-filter">
      <label><Search size={18} /><input type="search" aria-label="Search records" value={query} placeholder={'Search ' + page.toLowerCase()}
        onChange={event => setQuery(event.target.value)} /></label>
      <select aria-label="Filter by status" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All statuses</option>
        {options[page].map(option => <option key={option}>{option}</option>)}
      </select>
    </div>
    {content || <div className="ld-box ld-empty">
      <p>{query || filter ? 'No matching records.' : {
        Properties: 'Add a property to start tracking your units.',
        Tenants: 'Add a tenant and lease to a property to start tracking rent.',
        'Rent tracker': 'No rent scheduled for ' + monthLabel(period) + '.',
        Maintenance: 'No maintenance requests yet.',
        Payments: 'Recorded payments and receipts will appear here.',
      }[page]}</p>
      {(query || filter) && <button className="ld-link" onClick={() => { setQuery(''); setFilter('') }}>Clear filters</button>}
    </div>}
  </>
}

export default function Landlord({ user, properties, setAccount }) {
  const [page, setPage] = useState(currentPage)
  const [period, change] = useState(() => {
    const savedMonth = sessionStorage.getItem('rentora-month')
    return /^20\d\d-(0[1-9]|1[0-2])$/.test(savedMonth) ? savedMonth : today().slice(0, 7)
  })
  const [edit, open] = useState(null)
  const [notice, setNotice] = useState('')
  const units = properties.filter(p => !p.archived)
  const rows = monthlyRent(properties, period)
  const repairs = properties.flatMap(property => property.repairs.map(r => ({ ...r, property }))).sort(newest)

  useEffect(() => {
    const navigate = () => {
      setPage(currentPage())
      open(null)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = page + ' | Rentora' }, [page])
  useEffect(() => { sessionStorage.setItem('rentora-month', period) }, [period])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3800)
    return () => clearTimeout(timer)
  }, [notice])

  async function logout() {
    try {
      await request('auth/logout', {})
      sessionStorage.removeItem('rentora-month')
      location.replace('/login')
    } catch { setNotice('Unable to log out. Please try again.') }
  }

  function saved(property, action, result) {
    setAccount(old => ({
      ...old, properties: action === 'create'
        ? [property, ...old.properties.filter(p => p._id !== property._id)]
        : old.properties.map(p => p._id === property._id ? property : p),
    }))
    open(null)
    if (action === 'invite') open({ ...edit, action: 'delivery', result })
    else if (action === 'payment') open({ action: 'receipt', property, payment: property.payments.at(-1) })
    else setNotice({
      create: 'Property added', edit: 'Property updated', archive: 'Property archived',
      restore: 'Property restored', lease: 'Lease saved', void: 'Payment voided', repair: 'Request saved', revoke: 'Access revoked',
    }[action])
  }

  const [action, label] = !units.length ? ['create', 'Add property'] :
    page === 'Maintenance' ? ['repair', 'New request'] :
    page === 'Tenants' || page === 'Rent tracker' ? ['lease', 'Add tenant'] :
    page === 'Payments' ? ['tracker', 'Go to rent tracker'] : ['create', 'Add property']

  return <div className="ld">
    <aside className="ld-side">
      <Brand />
      <span className="ld-caption">Landlord workspace</span>
      <div className="ld-links" role="navigation" aria-label="Landlord menu">
        {pages.map(([name, Icon]) => <a key={name} href={'#' + slug(name)} aria-current={name === page ? 'page' : undefined}>
          <Icon size={19} />{name}
        </a>)}
      </div>
      <div className="ld-profile">
        <strong>{user.name}</strong><small>{user.email}</small>
        <button onClick={logout}><LogOut size={17} /> Log out</button>
      </div>
    </aside>
    <main className="ld-main">
      <div className="ld-heading">
        <h1>{page}</h1>
        <div className="ld-actions">
          {!['Payments', 'Maintenance'].includes(page) && <MonthSelector {...{ period, change }} />}
          {action === 'tracker' ? <a href="#rent-tracker" className="button primary">{label}<ArrowRight /></a>
            : <button className="button primary" onClick={() => open({ action })}><Plus />{label}</button>}
        </div>
      </div>
      {page === 'Overview' ? <Overview {...{ user, properties, period, change, rows, open, repairs }} />
        : <Records key={page} {...{ page, properties, period, rows, repairs, open }} />}
      {notice && <div className="ld-notice" role="status">{notice}</div>}
    </main>
    {edit && <Editor key={edit.action} edit={edit} properties={units} period={period}
      onClose={() => open(null)} onSaved={saved}
      onVoid={() => open({ ...edit, action: 'void' })} />}
  </div>
}
