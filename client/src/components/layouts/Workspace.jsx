import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LogOut, X } from 'lucide-react'
import { Brand } from '../../features/landing/LandingPage'
import { request } from '../../api/request'
import '../../features/landlord/landlord.css'
import './workspace.css'

export function Dialog({ title, onClose, children, busy }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const modal = ref.current
    modal.showModal()
    return () => modal.close()
  }, [])
  return <dialog ref={ref} className="ld-dialog" aria-labelledby="dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="ld-dialog-body">
      <div className="ld-between">
        <h2 id="dialog-title">{title}</h2>
        <button disabled={busy} className="icon-button" aria-label="Close" onClick={onClose}><X /></button>
      </div>
      {children}
    </div>
  </dialog>
}

export function Badge({ children }) {
  return <span className={'ld-status ' + children.toLowerCase().replaceAll(' ', '-')}>{children}</span>
}

export function Stats({ items }) {
  return <div className="ld-stats">
    {items.map(([title, number, detail, Icon, link]) =>
      <a href={link} className="ld-box" key={title}><div><span><Icon size={19} /></span>{title}</div>
        <strong>{number}</strong><small>{detail}</small>
      </a>)}
  </div>
}

export function Workspace({ user, pages, actions, children }) {
  const [error, setError] = useState('')
  const [hash, setHash] = useState(location.hash)
  const selected = pages.find(([link]) => link === hash) ?? pages[0]
  const role = user.role[0].toUpperCase() + user.role.slice(1)
  useEffect(() => {
    const go = () => { setHash(location.hash); window.scrollTo({ top: 0, behavior: 'instant' }) }
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])
  useEffect(() => { document.title = selected[1] + ' | Rentora' }, [selected])

  async function logout() {
    try {
      await request('auth/logout', {})
      location.replace('/login')
    } catch { setError('Unable to log out. Please try again.') }
  }
  return <div className="ld portal">
    <aside className="ld-side">
      <Brand /><span className="ld-caption">{role} workspace</span>
      <div className="ld-links" role="navigation" aria-label={role + ' menu'}>
        {pages.map(([link, title, Icon]) => <a key={link} href={link} aria-current={link === selected[0] ? 'page' : undefined}>
          <Icon size={19} />{title}
        </a>)}
      </div>
      <div className="ld-profile">
        <strong>{user.name}</strong><small>{user.email}</small>
        <button onClick={logout}><LogOut size={17} />Log out</button>
      </div>
    </aside>
    <main className="ld-main">
      <div className="ld-heading"><h1>{selected[1]}</h1>{actions}</div>
      {error && <p role="alert">{error}</p>}
      {children(selected[0])}
    </main>
  </div>
}
