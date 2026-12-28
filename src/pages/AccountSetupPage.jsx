import React, { useEffect, useState } from 'react'

export default function AccountSetupPage({ setup }) {
  const validKind = setup && ['invite', 'recovery'].includes(setup.kind)
  const [checking, setChecking] = useState(Boolean(validKind))
  const [user, setUser] = useState(null)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [warning, setWarning] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!validKind) return undefined
    let active = true
    setup.verify().then(value => { if (active) setUser(value) })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [setup, validKind])

  async function submit(e) {
    e.preventDefault(); setError('')
    if (password !== confirmation) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      const result = await setup.savePassword(password)
      setPassword(''); setConfirmation(''); setDone(true); setUser(null)
      if (!result.signedOut) setWarning('Your password was saved, but the previous link session could not be confirmed as signed out.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return <main className="container page-block">
    <section className="panel">
      <h1 className="panel-title">{setup?.kind === 'invite' ? 'Set Your Account Password' : 'Reset Your Account Password'}</h1>
      {checking && <p role="status">Verifying your secure link…</p>}
      {done && <p className="form-success" role="status">Your password has been saved. Sign in using your email and new password.</p>}
      {warning && <p className="panel-intro">{warning}</p>}
      {!checking && !done && !user && <p className="panel-intro">
        {setup?.kind === 'sign-in' ? 'Sign in to continue.' : 'This link is missing, invalid or expired. Request a fresh reset link from your team login.'}
      </p>}
      {!checking && !done && user && <form className="contact-form" onSubmit={submit}>
        <p className="panel-intro">Choose a new password for <strong>{user.email}</strong>. Your existing team permissions will not change.</p>
        <label>New password<input type="password" required minLength={12} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label>Confirm password<input type="password" required minLength={12} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
        <button className="load-more-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Password'}</button>
      </form>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="admin-form-actions">
        <a className="action-btn secondary" href="#/editor" onClick={() => setup?.clear()}>Job Editor Login</a>
        <a className="action-btn secondary" href="#/admin" onClick={() => setup?.clear()}>Administrator Login</a>
      </div>
    </section>
  </main>
}
