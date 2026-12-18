import { lazy, Suspense, useEffect, useState } from 'react'
import { request } from '../api/request'
import LandingPage from '../features/landing/LandingPage'
import { AuthPage } from '../features/auth/AuthPage'

const Landlord = lazy(() => import('../features/landlord/Landlord'))
const Tenant = lazy(() => import('../features/tenant/Tenant'))
const Admin = lazy(() => import('../features/admin/Admin'))
const Invitation = lazy(() => import('../features/tenant/Invitation'))

const path = location.pathname.replace(/\/$/, '') || '/'
const pages = ['/login', '/register', '/forgot-password', '/reset-password']
const dashboard = /^\/dashboard\/(landlord|tenant|admin)$/.test(path)
if (path === '/invite' && location.hash) {
  sessionStorage.setItem('rentora-invite', location.hash.slice(1))
  history.replaceState(null, '', '/invite')
}

export default function App() {
  const [account, setAccount] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    async function refresh() {
      try {
        const data = await request(dashboard ? path.slice(1) : 'auth/me')
        if (!current) return
        if (data.user && ['/login', '/register'].includes(path)) {
          location.replace(sessionStorage.getItem('rentora-invite') ? '/invite' : '/dashboard/' + data.user.role)
          return
        }
        setAccount(data)
        setFailed(false)
      } catch (error) {
        if (!current) return
        if (dashboard && error.status === 401) location.replace('/login')
        else if (dashboard && error.status === 403) location.replace('/')
        else setFailed(true)
      }
    }
    refresh()
    const recheck = event => {
      if (event.type === 'pageshow' && !event.persisted) return
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', recheck)
    window.addEventListener('pageshow', recheck)
    return () => {
      current = false
      document.removeEventListener('visibilitychange', recheck)
      window.removeEventListener('pageshow', recheck)
    }
  }, [])

  if (dashboard) {
    if (failed) return <main className="loading">Unable to load your account. <a href={path}>Try again</a></main>
    const loading = <main className="loading">Loading your account…</main>
    if (!account) return loading
    const Dashboard = { landlord: Landlord, admin: Admin, tenant: Tenant }[account.user.role]
    return <Suspense fallback={loading}>
      <Dashboard key={account.user.email} {...account} setAccount={setAccount} />
    </Suspense>
  }
  if (path === '/invite') {
    if (failed) return <main className="loading">Unable to open invitation. <a href="/invite">Try again</a></main>
    if (!account) return <main className="loading">Loading invitation…</main>
    return <Suspense fallback={null}><Invitation user={account.user} /></Suspense>
  }
  if (pages.includes(path)) return <AuthPage mode={path.slice(1)} />
  if (path === '/') return <LandingPage user={account?.user} />
  return <main className="loading">Page not found. <a href="/">Back to Rentora</a></main>
}
