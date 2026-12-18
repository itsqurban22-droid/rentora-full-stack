import { useState } from 'react'
import { Building2, KeyRound, LayoutDashboard, RefreshCw, Search, ShieldCheck, UsersRound, Wrench } from 'lucide-react'
import { Workspace, Stats, Badge, Dialog } from '../../components/layouts/Workspace'
import { request } from '../../api/request'
import { propertyName } from '../landlord/ledger'

const pages = [
  ['#overview', 'Overview', LayoutDashboard], ['#users', 'Users', UsersRound],
  ['#properties', 'Properties', Building2], ['#requests', 'Requests', Wrench],
]
const date = value => new Date(value).toLocaleDateString('en', { dateStyle: 'medium' })

function Access({ target, close, setAccount }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const action = target.suspended ? 'Restore' : 'Suspend'
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const { user } = await request('admin/access', {
        id: target._id, suspended: !target.suspended, reason: event.currentTarget.elements.reason.value,
      })
      setAccount(old => ({ ...old, users: old.users.map(row => row._id === user._id ? user : row) }))
      close()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <Dialog title={action + ' access'} onClose={close} busy={busy}>
    <form onSubmit={submit}>
      <strong>{target.name} · {target.email}</strong>
      <p>{target.suspended ? 'This user will be able to log in again.' : 'Current sessions will end. Rental records will be preserved.'}</p>
      <label>Reason for change<textarea name="reason" maxLength={200} required /></label>
      {error && <div role="alert">{error}</div>}
      <button className="button primary" disabled={busy}>{action} account</button>
    </form>
  </Dialog>
}

function Directory({ page, users, units, repairs, setAccount }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(20)
  const [target, setTarget] = useState(null)
  const isUser = page === '#users'
  const isUnit = page === '#properties'
  const filters = isUser ? ['landlord', 'tenant', 'admin', 'Suspended'] :
    isUnit ? ['Active', 'Archived'] : ['Open', 'In progress', 'Resolved', 'Urgent']
  const records = isUser ? users : isUnit ? units : repairs
  const rows = records.filter(row => {
    const text = isUser ? [row.name, row.email] : [propertyName(row.unitData || row), row.ownerName]
    const tags = isUser ? [row.role, row.suspended && 'Suspended'] :
      isUnit ? [row.archived ? 'Archived' : 'Active'] : [row.status, row.priority]
    return text.join(' ').toLowerCase().includes(query.toLowerCase().trim()) && (!filter || tags.includes(filter))
  })
  return <>
    <div className="ld-filter">
      <label><Search size={17} /><input aria-label="Search" type="search" placeholder={isUser ? 'Search name or email' : 'Search property or owner'}
        value={query} onChange={e => { setLimit(20); setQuery(e.target.value) }} /></label>
      <select aria-label="Filter" value={filter} onChange={e => { setLimit(20); setFilter(e.target.value) }}>
        <option value="">All records</option>
        {filters.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
      </select>
    </div>
    <div className="ld-box portal-list">
      {!rows.length && <p className="ld-empty">No matching records.</p>}
      {rows.slice(0, limit).map(row => <div className="portal-row" key={row._id}>
        {isUser ? <>
          <div><b>{row.name}</b><small>{row.email} · Joined {date(row.createdAt)}</small>
            {!!row.accessHistory?.length && <details>
              <summary>Access history</summary>
              {[...row.accessHistory].reverse().map(event => <p key={event._id}>
                {event.action} by {event.by} on {date(event.at)} · {event.reason}
              </p>)}
            </details>}
          </div>
          <div><span>{row.role}</span><Badge>{row.suspended ? 'Suspended' : 'Active'}</Badge>
            {row.role !== 'admin' && <button className={row.suspended ? 'ld-link' : 'ld-danger'} onClick={() => setTarget(row)}>
              {row.suspended ? 'Restore' : 'Suspend'}
            </button>}
          </div>
        </> : isUnit ? <>
          <div><b>{propertyName(row)}</b><small>{row.ownerName}</small></div>
          <div>{row.linked} linked leases · {row.requests.length} requests<Badge>{row.archived ? 'Archived' : 'Active'}</Badge></div>
        </> : <>
          <div><b>{propertyName(row.unitData)}</b><small>{row.ownerName} · Opened {date(row.createdAt)}</small></div>
          <div><Badge>{row.priority}</Badge><Badge>{row.status}</Badge></div>
        </>}
      </div>)}
    </div>
    {limit < rows.length && <button className="button secondary" onClick={() => setLimit(limit + 20)}>Show more</button>}
    {target && <Access target={target} close={() => setTarget(null)} setAccount={setAccount} />}
  </>
}

export default function Admin({ user, users, units, setAccount }) {
  const owners = new Map(users.map(u => [u._id, u.name]))
  const properties = units.map(unit => ({ ...unit, ownerName: owners.get(unit.owner) }))
  const repairs = properties.flatMap(p => p.requests.map(r => ({ ...r, unitData: p, ownerName: p.ownerName })))
    .sort((a,b) => b.createdAt.localeCompare(a.createdAt))
  const pending = repairs.filter(r => r.status !== 'Resolved')
  const events = users.flatMap(u => (u.accessHistory || []).map(event => ({ ...event, name: u.name })))
    .sort((a,b) => b.at.localeCompare(a.at))
  const actions = <button className="button secondary" onClick={() => location.reload()}><RefreshCw />Refresh</button>
  return <Workspace {...{ user, pages, actions }}>
    {page => page === '#overview' ? <>
      <Stats items={[
        ['Users', users.length, users.filter(u => u.suspended).length + ' suspended', UsersRound, '#users'],
        ['Active units', units.filter(p => !p.archived).length, units.length + ' total', Building2, '#properties'],
        ['Linked leases', units.reduce((sum,p) => sum + p.linked, 0), 'Across all units', KeyRound, '#properties'],
        ['Open requests', pending.length, pending.filter(r => r.priority === 'Urgent').length + ' urgent', Wrench, '#requests'],
      ]} />
      <div className="ld-panes">
        <section className="ld-box portal-list">
          <div className="portal-row"><h2>Recent signups</h2><a className="ld-link" href="#users">Manage users</a></div>
          {users.slice(0, 6).map(person => <div className="portal-row" key={person._id}>
            <div><b>{person.name}</b><small>{person.role} · {date(person.createdAt)}</small></div>
            <Badge>{person.suspended ? 'Suspended' : 'Active'}</Badge>
          </div>)}
        </section>
        <section className="ld-box portal-list">
          <div className="portal-row"><h2>Access changes</h2><ShieldCheck color="#145ff1" /></div>
          {!events.length && <p className="ld-empty">No changes recorded yet.</p>}
          {events.slice(0, 6).map(event => <div className="portal-row" key={event._id}>
            <div><b>{event.name} · {event.action}</b><small>{event.by} · {date(event.at)}</small></div>
          </div>)}
        </section>
      </div>
    </> : <Directory key={page} {...{ page, users, units: properties, repairs, setAccount }} />}
  </Workspace>
}
