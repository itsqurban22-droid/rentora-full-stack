import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUp, ArrowUpRight, Building2, Check, ChevronDown, CirclePlay,
  House, KeyRound, Menu, ReceiptText, Wallet, Wrench, X,
} from 'lucide-react'
import apartments from '../../assets/branding/apartments.webp'
import Demo from './Demo'
import './landing.css'

const links = [
  ['home', 'Home'],
  ['features', 'Features'],
  ['how-it-works', 'How it works'],
  ['faq', 'FAQs'],
]

const features = [
  [Building2, 'Property management', 'See which units are occupied and keep lease details with each property.'],
  [Wallet, 'Rent tracking', 'Check due dates, spot overdue rent and see how much has been collected.'],
  [ReceiptText, 'Digital receipts', 'Look up past payments and find the receipt for any month.'],
  [Wrench, 'Maintenance requests', 'Report a repair and follow its progress until the issue is resolved.'],
]

const guides = {
  landlord: [
    ['Add your property', 'Enter the address and list the units you rent out.'],
    ['Connect with tenants', 'Link a tenant to each unit and set the monthly rent and due date.'],
    ['Follow each payment', 'Record rent as it comes in and see which units still have a balance.'],
  ],
  tenant: [
    ['Join your rental', 'Connect to the unit your landlord has set up for you.'],
    ['Check your rent', 'See what you owe, when it’s due and which payments have been recorded.'],
    ['Keep your records', 'Find past receipts and track any repairs you’ve requested.'],
  ],
}

const questions = [
  ['Can I try Rentora without an account?', 'Yes. Open the demo to explore either role with sample records. You can try recording a payment and check the matching receipt. The demo resets when you close it.'],
  ['Can I manage multiple units?', 'The landlord view groups rent records by property and unit. Try the demo to see how payments from several units contribute to the monthly total.'],
  ['What can tenants see?', 'The tenant view focuses on one rental. It shows the rent balance, payment dates and receipts for that unit.'],
  ['Does the demo move real money?', 'No. Recording a payment in the demo only changes the sample records in your browser. No money is transferred and no banking details are needed.'],
]

export function Brand() {
  return <a className="brand" href="/#home" aria-label="Rentora home"><img src="/rentora.svg" width="38" height="38" alt="" />Rentora</a>
}

function Header({ user }) {
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState('home')
  const menuButton = useRef(null)

  useEffect(() => {
    const sections = links.map(([id]) => document.getElementById(id))
    function updateActive() {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      const current = sections.filter(section => section.getBoundingClientRect().top <= 120).at(-1)
      setActive(atEnd ? 'faq' : current?.id ?? 'home')
    }
    updateActive()
    window.addEventListener('scroll', updateActive, { passive: true })
    return () => window.removeEventListener('scroll', updateActive)
  }, [])

  return (
    <header onKeyDown={event => {
      if (expanded && event.key === 'Escape') {
        setExpanded(false)
        menuButton.current.focus()
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false)
    }}>
      <div className="container header-inner">
        <Brand />
        <button className="icon-button menu-button" ref={menuButton} aria-controls="site-nav"
          aria-label={expanded ? 'Close navigation' : 'Open navigation'} aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          {expanded ? <X /> : <Menu />}
        </button>
        <nav id="site-nav" className={expanded ? 'expanded' : ''} aria-label="Main">
          {links.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}
              onClick={() => setExpanded(false)}>{label}</a>
          ))}
        </nav>
        <div className="header-actions">
          {!user && <a className="login-link" href="/login">Log in</a>}
          <a className="button primary" href={user ? '/dashboard/' + user.role : '/register'}>
            {user ? 'Dashboard' : 'Get started'} <ArrowRight size={18} />
          </a>
        </div>
      </div>
    </header>
  )
}

function RentalPreview() {
  return (
    <div className="hero-art" aria-hidden="true">
      <img src={apartments} fetchPriority="high" alt="" />
      <div className="float-card rent-card">
        <div className="rent-title"><span><Wallet size={18} /></span>Rent collected</div>
        <div className="rent-total">$12,450 <small><ArrowUpRight size={14} />12%</small></div>
        <svg viewBox="0 0 200 52" fill="none">
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#418aff" stopOpacity=".32" />
              <stop offset="1" stopColor="#418aff" stopOpacity="0" />
            </linearGradient>
            <path id="trend" d="M2 43 Q12 42 21 34 T39 31 T58 30 L78 18 Q84 15 94 22 T114 27 L135 13 Q145 7 155 13 T176 14 L195 4" />
          </defs>
          <path fill="url(#area)" d="M2 43 Q12 42 21 34 T39 31 T58 30 L78 18 Q84 15 94 22 T114 27 L135 13 Q145 7 155 13 T176 14 L195 4 V52 H2Z" />
          <use href="#trend" stroke="#246cf6" strokeWidth="3" strokeLinecap="round" />
          <circle cx="195" cy="4" r="4" fill="#246cf6" />
        </svg>
      </div>
      <div className="float-card payment-card">
        <span><Check size={20} strokeWidth={3} /></span>
        <div>Payment received<small>Unit 4B • $1,250</small></div>
      </div>
    </div>
  )
}

function HowItWorks({ onDemo }) {
  const [role, setRole] = useState('landlord')
  return (
    <section id="how-it-works" className="section guide">
      <div className="container">
        <h2>How it works</h2>
        <div className="switch" role="group" aria-label="Choose a guide">
          <button aria-pressed={role === 'landlord'} onClick={() => setRole('landlord')}><House />For landlords</button>
          <button aria-pressed={role === 'tenant'} onClick={() => setRole('tenant')}><KeyRound />For tenants</button>
        </div>
        <ol className="steps">
          {guides[role].map(([title, copy], index) => (
            <li key={title}><span>{index + 1}</span><h3>{title}</h3><p>{copy}</p></li>
          ))}
        </ol>
        <button className="button primary" onClick={() => onDemo(role)}>Try the {role} demo <ArrowRight /></button>
      </div>
    </section>
  )
}

export default function LandingPage({ user }) {
  const [demo, setDemo] = useState(null)
  return (
    <>
      <Header user={user} />
      <main>
        <section id="home" className="hero">
          <RentalPreview />
          <div className="container">
            <div className="hero-copy">
              <div className="eyebrow"><Building2 size={16} /> All-in-one rental management</div>
              <h1>Manage rentals.<br /><span>Simplify life.</span></h1>
              <p>Track rent, manage properties, and handle maintenance requests in one place built for landlords and tenants.</p>
              <div className="actions">
                <a className="button primary" href={user ? '/dashboard/' + user.role : '/register'}>
                  {user ? 'Dashboard' : 'Get started'} <ArrowRight />
                </a>
                <button className="button secondary" onClick={() => setDemo('choose')}><CirclePlay />View demo</button>
              </div>
            </div>
          </div>
        </section>
        <section id="features" className="container section features">
          <h2>Everything you need to manage rentals</h2>
          <div className="feature-grid">
            {features.map(([Icon, title, copy]) => (
              <article key={title}>
                <span className="feature-icon"><Icon size={25} /></span>
                <h3>{title}</h3><p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <HowItWorks onDemo={setDemo} />
        <section id="faq" className="container section faq">
          <h2>Frequently asked questions</h2>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<ChevronDown /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <footer>
        <div className="container">
          <Brand />
          <span>© {new Date().getFullYear()} Rentora</span>
          <a href="#home">Back to top <ArrowUp size={16} /></a>
        </div>
      </footer>
      {demo && <Demo initialView={demo} onClose={() => setDemo(null)} />}
    </>
  )
}
