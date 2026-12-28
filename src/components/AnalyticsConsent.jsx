import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CONSENT_KEY, readConsent, writeConsent, publicCategory, analyticsEvent } from '../lib/analyticsPolicy.js'

// Deliberately not configured in CI or production until the isolated transport is browser-tested.
export const ANALYTICS_ENABLED = import.meta.env.VITE_ENABLE_CONSENT_ANALYTICS === 'true'
const initialChoice = () => { try { return readConsent(window.localStorage) } catch { return null } }

export default function AnalyticsConsent({ location }) {
  const [choice, setChoice] = useState(initialChoice)
  const [settings, setSettings] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const frame = useRef(null)
  const ready = useRef(false)
  const lastView = useRef(null)
  const category = publicCategory(location.pathname, location.search, location.hash, window.location.search)
  const active = ANALYTICS_ENABLED && choice === 'allow' && !!category
  const viewKey = active ? location.pathname : null

  useEffect(() => {
    if (!ANALYTICS_ENABLED) return
    const sync = (event) => {
      if (event.key === CONSENT_KEY || event.key === null) setChoice(initialChoice())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const send = (action) => {
    // Recheck the current URL, including route transitions and cross-tab revocation.
    if (initialChoice() !== 'allow' || window.location.hash !== '#' + location.pathname && !(location.pathname === '/' && window.location.hash === '')) return
    const payload = analyticsEvent({enabled: ANALYTICS_ENABLED, consent: choice, category, action})
    if (!ready.current || !payload || !frame.current?.contentWindow) return
    // The target has an opaque, sandboxed origin. Only the fixed enum payload is transmitted.
    frame.current.contentWindow.postMessage(payload, '*')
  }
  const pageView = () => {
    if (!viewKey || lastView.current === viewKey || !ready.current) return
    send('page_view')
    lastView.current = viewKey
  }
  useEffect(() => {
    if (!active) { ready.current = false; lastView.current = null; return }
    pageView()
    const capture = (event) => {
      if (event.isTrusted && event.target instanceof Element && event.target.closest('a[data-pjh-application]')) send('application_click')
    }
    document.addEventListener('click', capture, true)
    return () => document.removeEventListener('click', capture, true)
  }, [active, viewKey, choice, category])
  const save = (next) => {
    let saved = false
    try { saved = writeConsent(window.localStorage, next) } catch {}
    setChoice(saved ? next : null)
    setStorageError(!saved)
    setSettings(false)
  }
  if (!ANALYTICS_ENABLED) return null
  return <>
    {active && <iframe ref={frame} src="/analytics-frame.html" title="Optional visitor statistics" sandbox="allow-scripts" referrerPolicy="no-referrer" hidden onLoad={() => { ready.current = true; pageView() }} />}
    {category && (choice === null || settings) && <section className="panel" aria-label="Optional analytics settings" style={{padding: '1rem', margin: '1rem 0'}}>
      <p>Allow optional Google Analytics to measure public vacancy page views and application-link clicks? It uses limited device and usage data. Rejecting does not affect website access. Advertising remains disabled. <Link to="/privacy">Privacy policy</Link>.</p>
      <button type="button" className="action-btn secondary" onClick={() => save('deny')}>Reject analytics</button>{' '}
      <button type="button" className="action-btn" onClick={() => save('allow')}>Allow analytics</button>
      {storageError && <p role="status">Your choice could not be saved. Analytics stays disabled.</p>}
    </section>}
    {(category || location.pathname === '/privacy') && choice !== null && !settings &&
      <button type="button" className="action-btn secondary" onClick={() => { if (location.pathname === '/privacy') save('deny'); else setSettings(true) }}>
        {location.pathname === '/privacy' ? 'Withdraw analytics consent' : 'Analytics settings'}
      </button>}
  </>
}
