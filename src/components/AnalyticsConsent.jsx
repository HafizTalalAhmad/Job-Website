import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CONSENT_KEY, readConsent, writeConsent, publicCategory, analyticsEvent } from '../lib/analyticsPolicy.js'

// Fail closed: production remains disabled until the server relay is validated.
export const ANALYTICS_ENABLED = import.meta.env.VITE_ENABLE_CONSENT_ANALYTICS === 'true'
const initialChoice = () => { try { return readConsent(window.localStorage) } catch { return null } }

export default function AnalyticsConsent({ location }) {
  const [choice, setChoice] = useState(initialChoice)
  const [settings, setSettings] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const pending = useRef(new Set())
  const lastView = useRef(null)
  const category = publicCategory(location.pathname, location.search, location.hash, window.location.search)
  const active = ANALYTICS_ENABLED && choice === 'allow' && !!category
  const viewKey = active ? location.pathname : null
  const cancelPending = () => { for (const controller of pending.current) controller.abort(); pending.current.clear() }

  useEffect(() => {
    if (!ANALYTICS_ENABLED) return
    const sync = (event) => {
      if (event.key === CONSENT_KEY || event.key === null) { const next=initialChoice(); if(next!=='allow') cancelPending(); setChoice(next) }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const send = (action) => {
    // Recheck the current URL, including route transitions and cross-tab revocation.
    if (initialChoice() !== 'allow' || window.location.hash !== '#' + location.pathname && !(location.pathname === '/' && window.location.hash === '')) return
    const payload = analyticsEvent({enabled: ANALYTICS_ENABLED, consent: choice, category, action})
    const publicKey=import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!payload || !publicKey) return
    const controller=new AbortController(); pending.current.add(controller)
    // Fixed destination, public anon credential only; never forward session credentials or URL/referrer.
    fetch('https://cjrtfplzbrmfnopsucyg.supabase.co/functions/v1/consent-analytics',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:publicKey,Authorization:'Bearer '+publicKey,'x-pjh-client':publicKey},
      credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',body:JSON.stringify(payload),signal:controller.signal
    }).catch(()=>{}).finally(()=>pending.current.delete(controller))
  }
  const pageView = () => {
    if (!viewKey || lastView.current === viewKey) return
    send('page_view')
    lastView.current = viewKey
  }
  useEffect(() => {
    if (!active) { cancelPending(); lastView.current = null; return }
    pageView()
    const capture = (event) => {
      if (event.isTrusted && event.target instanceof Element && event.target.closest('a[data-pjh-application]')) send('application_click')
    }
    document.addEventListener('click', capture, true)
    return () => document.removeEventListener('click', capture, true)
  }, [active, viewKey, choice, category])
  const save = (next) => {
    if(next !== 'allow') cancelPending()
    let saved = false
    try { saved = writeConsent(window.localStorage, next) } catch {}
    setChoice(saved ? next : null)
    setStorageError(!saved)
    setSettings(false)
  }
  if (!ANALYTICS_ENABLED) return null
  return <>
    {category && (choice === null || settings) && <section className="panel" aria-label="Optional analytics settings" style={{padding: '1rem', margin: '1rem 0'}}>
      <p>Allow optional Google Analytics to measure public vacancy page views and application-link clicks? Only a broad page category and event type are sent, without account details, search terms or application URLs. Rejecting does not affect website access. Anonymous combined site counts are measured separately without cookies or visitor identifiers. Advertising remains disabled. <Link to="/privacy">Privacy policy</Link>.</p>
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
