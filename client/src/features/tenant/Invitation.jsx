import { useEffect, useState } from 'react'
import { Brand } from '../landing/LandingPage'
import { request } from '../../api/request'
import { money, propertyName } from '../landlord/ledger'
import '../../features/landlord/landlord.css'
import '../../components/layouts/workspace.css'

export default function Invitation({ user }) {
  const [details, setDetails] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const token = sessionStorage.getItem('rentora-invite')
  useEffect(() => {
    if (user?.role !== 'tenant' || !token) return
    request('tenant/invitation', { token }).then(setDetails).catch(err => setError(err.message))
  }, [user?.role, user?.email, token])

  async function accept() {
    setBusy(true)
    try {
      await request('tenant/invitation', { token, accept: true })
      sessionStorage.removeItem('rentora-invite')
      location.replace('/dashboard/tenant')
    } catch (err) { setError(err.message); setBusy(false) }
  }

  async function switchAccount() {
    try {
      await request('auth/logout', {})
      location.replace('/login')
    } catch (err) { setError(err.message) }
  }

  return <main className="invitation">
    <section>
      <Brand />
      <h1>Lease invitation</h1>
      {!token ? <p>Open the full link from your landlord to continue.</p> :
        !user ? <>
          <p>Use the email address your landlord invited. You’ll review the lease before connecting it to your account.</p>
          <a className="button primary" href="/register">Create tenant account</a>
          <a className="ld-link" href="/login">Log in to an existing account</a>
        </> : <>
          <p>Signed in as {user.email}</p>
          {user.role !== 'tenant' && <p>Use a tenant account to accept this invitation.</p>}
          {details && user.role === 'tenant' && <>
            <h2>{propertyName(details)}</h2>
            <p>{details.address}<br />Landlord · {details.landlord}<br />{money(details.rent)} per month<br />{details.start} – {details.end || 'Ongoing'}</p>
            <button className="button primary" disabled={busy} onClick={accept}>Accept invitation</button>
          </>}
          <button className="ld-link" onClick={switchAccount}>Switch account</button>
        </>}
      {error && <p role="alert">{error}</p>}
      <a className="ld-link" href="/" onClick={() => sessionStorage.removeItem('rentora-invite')}>Cancel invitation review</a>
    </section>
  </main>
}
