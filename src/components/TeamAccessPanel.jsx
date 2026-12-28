import React, { useEffect, useState } from 'react'
import { grantJobEditor, listJobEditors, revokeJobEditor, setJobEditorFeaturedAccess, setJobEditorArchiveAccess } from '../lib/editorAuth'

export default function TeamAccessPanel() {
  const [members, setMembers] = useState([])
  const [userId, setUserId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    listJobEditors().then(rows => { if (active) setMembers(rows) })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  async function grant(e) {
    e.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const row = await grantJobEditor(userId, name)
      setMembers(prev => [...prev, row])
      setUserId(''); setName('')
      setNotice('Job Editor access granted.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function toggleFeatured(member) {
    const enable = member.can_feature_jobs !== true
    if (!window.confirm((enable ? 'Grant' : 'Revoke') + ' featured-job access for ' + member.display_name + '? Existing job listings will remain unchanged.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      const row = await setJobEditorFeaturedAccess(member.user_id, enable)
      setMembers(prev => prev.map(m => m.user_id === row.user_id ? row : m))
      setNotice(enable ? 'Featured-job access granted.' : 'Featured-job access removed.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function toggleArchive(member) {
    const enable = member.can_archive_jobs !== true
    if (!window.confirm((enable ? 'Grant' : 'Revoke') + ' archive access for ' + member.display_name + '? Existing listings will remain unchanged.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      const row = await setJobEditorArchiveAccess(member.user_id, enable)
      setMembers(prev => prev.map(m => m.user_id === row.user_id ? row : m))
      setNotice(enable ? 'Archive access granted.' : 'Archive access removed.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function revoke(member) {
    if (!window.confirm('Remove Job Editor access for ' + member.display_name + '? Their published jobs will remain.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      await revokeJobEditor(member.user_id)
      setMembers(prev => prev.filter(m => m.user_id !== member.user_id))
      setNotice('Job Editor access removed.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return (
    <section className="panel">
      <div className="panel-head-row">
        <h2 className="panel-title">Team Access</h2>
        <a className="action-btn secondary" href="#/editor">Open Job Editor Portal</a>
      </div>
      <p className="panel-intro">Editors can publish and edit their own vacancies. You can separately grant featured-job and archive access for their own posts. Only administrators can restore or delete jobs, manage team access, or view messages and subscribers.</p>
      <p className="panel-intro">First create a separate user in Supabase Authentication → Users. Copy their User UID below. Share their private sign-in credentials separately.</p>
      <form className="contact-form" onSubmit={grant}>
        <label>Team member name
          <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Team member name" />
        </label>
        <label>Supabase User UID
          <input required value={userId} onChange={e => setUserId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        </label>
        <button className="load-more-btn" disabled={busy} type="submit">Grant Job Editor Access</button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {!members.length && !busy && !error && <p className="panel-intro">No job editors have been added.</p>}
      <div className="admin-job-list">{members.map(member => (
        <article key={member.user_id} className="admin-job-item">
          <div><h3>{member.display_name}</h3><p>User UID: {member.user_id}</p><p>{member.can_feature_jobs ? "Featured-job access: enabled" : "Featured-job access: disabled"}</p><p>{member.can_archive_jobs ? "Archive access: enabled" : "Archive access: disabled"}</p></div>
          <div className="admin-job-actions"><button type="button" className="action-btn secondary" disabled={busy} onClick={() => toggleFeatured(member)}>{member.can_feature_jobs ? "Revoke Featured Access" : "Grant Featured Access"}</button><button type="button" className="action-btn secondary" disabled={busy} onClick={() => toggleArchive(member)}>{member.can_archive_jobs ? "Revoke Archive Access" : "Grant Archive Access"}</button><button type="button" className="action-btn secondary" disabled={busy} onClick={() => revoke(member)}>Remove Access</button></div>
        </article>
      ))}</div>
    </section>
  )
}
