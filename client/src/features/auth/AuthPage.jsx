import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Building2, Check, CircleCheck, Eye, EyeOff, KeyRound,
  LockKeyhole, Mail, UserRound,
} from 'lucide-react'
import { Brand } from '../landing/LandingPage'
import { request } from '../../api/request'
import apartments from '../../assets/branding/apartments.webp'
import './auth.css'

const pages = {
  register: ['Create your account', 'Choose how you’ll use Rentora.', 'Create account'],
  login: ['Welcome back', 'Log in to your Rentora account.', 'Log in'],
  'forgot-password': ['Forgot your password?', 'Enter your account email to request a reset link.', 'Send reset link'],
  'reset-password': ['Set a new password', 'Choose a password for your Rentora account.', 'Save password'],
}

function Field({ label, name, type = 'text', icon: Icon, autoComplete, help, ...props }) {
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="input-box">
        <Icon size={18} />
        <input id={name} name={name} type={visible ? 'text' : type} required
          autoComplete={autoComplete} aria-describedby={help ? name + '-help' : undefined} {...props} />
        {password && <button type="button" className="icon-button" onClick={() => setVisible(!visible)}
          aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}>
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>}
      </div>
      {help && <small id={name + '-help'}>{help}</small>}
    </div>
  )
}

function RolePicker() {
  return (
    <fieldset className="role-picker">
      <legend>Account type</legend>
      {[['landlord', Building2], ['tenant', KeyRound]].map(([role, Icon]) => (
        <label key={role}>
          <input type="radio" name="role" value={role} defaultChecked={role === 'landlord'} />
          <Icon size={21} />{role}<span><Check size={12} strokeWidth={3} /></span>
        </label>
      ))}
    </fieldset>
  )
}

function Confirmation({ reset, local }) {
  return (
    <div className="confirmation" role="status">
      <CircleCheck size={42} />
      <h1>{reset ? 'Password saved' : local ? 'Reset requested' : 'Check your inbox'}</h1>
      <p>{reset ? 'Log in with your new password to continue.' : local
        ? 'If this account exists, the local reset link will appear in server/.local/reset-link.txt. It expires in 15 minutes.'
        : 'If this account exists, a link will arrive by email. It expires in 15 minutes.'}</p>
      <a className="button primary" href="/login">Back to login <ArrowRight /></a>
      {!reset && <a href="/forgot-password">Request another link</a>}
    </div>
  )
}

export function AuthPage({ mode }) {
  const register = mode === 'register'
  const login = mode === 'login'
  const reset = mode === 'reset-password'
  const [title, subtitle, action] = pages[mode]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const [token] = useState(() => location.hash.slice(1))
  useEffect(() => {
    document.title = title + ' | Rentora'
    if (reset && token) history.replaceState(null, '', location.pathname)
  }, [title, reset, token])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const { confirm, ...data } = Object.fromEntries(new FormData(event.currentTarget))
    if (register && !data.name.trim()) return setError('Enter your full name.')
    if (register || reset) {
      if (data.password.trim().length < 12 || new TextEncoder().encode(data.password).length > 72) {
        return setError('Use at least 12 characters and at most 72 bytes for your password.')
      }
      if (data.password !== confirm) return setError('Passwords do not match.')
    }
    if (reset) data.token = token
    setError('')
    setBusy(true)
    try {
      const result = await request('auth/' + mode, data)
      if (result?.user) location.replace(sessionStorage.getItem('rentora-invite') ? '/invite' : '/dashboard/' + result.user.role)
      else setDone({ local: result?.local })
    } catch (err) {
      setError(err.status ? err.message : 'Unable to connect. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-photo" style={{ backgroundImage: 'url(' + apartments + ')' }}>
        <div><strong>Manage rentals.<br />Simplify life.</strong>
          <p>One place for landlords and tenants to keep track of every rental.</p>
        </div>
      </div>
      <section className="auth-panel">
        <div className="auth-top">
          <Brand /><a href="/"><ArrowLeft size={16} /> Back to home</a>
        </div>
        <div className="auth-content">
          {done ? <Confirmation reset={reset} local={done.local} /> : (
            <>
              <h1>{title}</h1>
              <p>{subtitle}</p>
              <form onSubmit={submit}>
                {register && <>
                  {sessionStorage.getItem('rentora-invite')
                    ? <><input type="hidden" name="role" value="tenant" /><p>Tenant invitation · Use the invited email address.</p></>
                    : <RolePicker />}
                  <Field label="Full name" name="name" icon={UserRound} placeholder="Your full name" autoComplete="name" maxLength={80} />
                </>}
                {!reset && <Field label="Email address" name="email" type="email" icon={Mail}
                  autoComplete="email" placeholder="you@example.com" maxLength={254} />}
                {(register || login || reset) && <Field label={reset ? 'New password' : 'Password'} name="password"
                  type="password" icon={LockKeyhole} autoComplete={login ? 'current-password' : 'new-password'}
                  placeholder={login ? 'Enter your password' : 'At least 12 characters'} />}
                {(register || reset) && <Field label="Confirm password" name="confirm" type="password"
                  icon={LockKeyhole} autoComplete="new-password" placeholder="Repeat your password" />}
                {login && <a className="forgot" href="/forgot-password">Forgot password?</a>}
                {error && <div role="alert">{error}</div>}
                {reset && !token && <div role="alert">Open the full link from your reset message.</div>}
                <button className="button primary" disabled={busy || (reset && !token)}>
                  {busy ? 'Please wait…' : action} <ArrowRight />
                </button>
              </form>
              <div className="auth-switch">
                {register && <>Already have an account? <a href="/login">Log in</a></>}
                {login && <>New to Rentora? <a href="/register">Create an account</a></>}
                {reset && <a href="/forgot-password">Request a new link</a>}
                {mode === 'forgot-password' && <a href="/login">Back to login</a>}
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
