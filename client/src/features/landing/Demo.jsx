import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Building2, Check, KeyRound, X } from 'lucide-react'
import './demo.css'

const units = [
  { unit: '2A', amount: 1400 },
  { unit: '3C', amount: 1600 },
  { unit: '4B', amount: 1250 },
]
const rent = units[2].amount
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

function Landlord({ paid, record }) {
  const total = units.reduce((sum, { unit, amount }) => sum + (unit === '4B' && !paid ? 0 : amount), 0)
  return (
    <>
      <div className="balance">
        <span>June rent collected</span>
        <strong>{usd.format(total)}</strong>
      </div>
      {units.map(({ unit, amount }) => (
        <div key={unit} className="ledger-row">
          <b>Unit {unit}</b>
          <span>{usd.format(amount)}</span>
          {unit === '4B' && !paid
            ? <button className="button primary" onClick={record}>Mark paid</button>
            : <span className="paid"><Check size={15} /> Paid</span>}
        </div>
      ))}
      <p role="status">{paid
        ? 'Payment recorded for 4B. Switch to the tenant view to see the June receipt.'
        : 'Try marking unit 4B as paid to update the total and create a receipt.'}</p>
    </>
  )
}

function Tenant({ paid }) {
  const months = paid ? ['June', 'May', 'April'] : ['May', 'April']
  const [receipt, setReceipt] = useState(null)
  return (
    <>
      <div className="balance">
        <span>Unit 4B · June rent due</span>
        <strong>{usd.format(paid ? 0 : rent)}</strong>
      </div>
      {months.map(month => (
        <div key={month}>
          <div className="ledger-row">
            <b>{month}</b>
            <span>{usd.format(rent)}</span>
            <button className="receipt-button" aria-expanded={month === receipt}
              onClick={() => setReceipt(month === receipt ? null : month)}>
              {month === receipt ? 'Hide' : 'View'} receipt
            </button>
          </div>
          {month === receipt && <div className="receipt">
            <b>Sample rent receipt · Unit 4B</b>
            <span>Oak House · {month} 1, 2026</span>
            <span>Paid in full · {usd.format(rent)} · Balance $0</span>
          </div>}
        </div>
      ))}
      {!paid && <p>Switch to the landlord view to record June’s payment for unit 4B.</p>}
    </>
  )
}

export default function Demo({ initialView, onClose }) {
  const [view, setView] = useState(initialView)
  const [paid, setPaid] = useState(false)
  const dialog = useRef(null)
  const heading = useRef(null)
  const choosing = view === 'choose'

  // Close before React removes the dialog so the browser can restore focus.
  useLayoutEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  useLayoutEffect(() => {
    heading.current.focus()
  }, [choosing])

  return (
    <dialog ref={dialog} aria-labelledby="demo-title" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="demo">
        <button aria-label="Close demo" className="icon-button close" onClick={onClose}><X /></button>
        <span className="demo-tag">Rentora demo</span>
        <h2 id="demo-title" tabIndex={-1} ref={heading}>{choosing ? 'How do you rent?' : 'Oak House'}</h2>
        {choosing ? (
          <>
            <p>Choose a starting view to try Rentora with sample data. You can switch roles at any time.</p>
            <button className="choice" onClick={() => setView('landlord')}><Building2 />I’m a landlord <ArrowRight /></button>
            <button className="choice" onClick={() => setView('tenant')}><KeyRound />I’m a tenant <ArrowRight /></button>
          </>
        ) : (
          <>
            <div className="switch" role="group" aria-label="Demo role">
              {['landlord', 'tenant'].map(role => (
                <button key={role} aria-pressed={role === view} onClick={() => setView(role)}>{role}</button>
              ))}
            </div>
            {view === 'landlord'
              ? <Landlord paid={paid} record={() => setPaid(true)} />
              : <Tenant paid={paid} />}
            <small>Sample data only. Closing the demo resets your changes.</small>
          </>
        )}
      </div>
    </dialog>
  )
}
