import React, { useEffect, useMemo, useState } from 'react'
import Breadcrumbs from '../components/Breadcrumbs'
import RecordPagination from '../components/RecordPagination'
import { hasSupabaseAuthConfig } from '../lib/supabaseAuth'
import { changeEditorPassword, fetchCurrentEditor, loginEditor, logoutEditor } from '../lib/editorAuth'
import { archiveEditorJob, editEditorJob, fetchEditorJobs, publishEditorJob, restoreEditorJob } from '../lib/editorJobsApi'
import { validatePosterFile } from '../lib/jobsApi'
import { requestPasswordSetup } from '../lib/authSetup'
import { pakistanToday, publicationError, jobStatus, statusLabels } from '../utils/jobQuality'
import { paginate } from '../utils/pagination'

function emptyForm() {
  return {
    title: '', organization: '', type: 'government', city: '', province: '', country: 'In Pakistan',
    category: '', industry: '', employmentType: 'Full Time', source: '', postDate: pakistanToday(),
    deadline: '', summary: '', description: '', jobPositions: '', keywords: '', applyProcedure: '',
    applyLink: '', posterImage: '', posterPath: '', isFeatured: false, isArchived: false
  }
}
const field = (key, label, inputType = 'text', required = true) => ({ key, label, inputType, required })
const fields = [
  field('title', 'Job title'), field('organization', 'Employer / department'), field('city', 'City'),
  field('province', 'Province / region'), field('category', 'Profession / category'),
  field('industry', 'Industry'), field('source', 'Source / newspaper'), field('postDate', 'Post date', 'date'),
  field('deadline', 'Application deadline', 'date'), field('applyLink', 'Original official notice / application URL', 'url')
]
const employmentTypes = ['Full Time', 'Part Time', 'Contract', 'Internship', 'Remote']
const textAreas = [
  field('summary', 'Short summary'), field('description', 'Full job description'),
  field('jobPositions', 'Job positions (one per line)'), field('keywords', 'Keywords (one per line)', 'text', false),
  field('applyProcedure', 'How to apply')
]

export default function JobEditorPage() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changeOpen, setChangeOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState('')
  const [file, setFile] = useState(null)
  const [fileKey, setFileKey] = useState(0)
  const [verified, setVerified] = useState(false)
  const [jobs, setJobs] = useState([])
  const [inventoryReady, setInventoryReady] = useState(false)
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const update = (key, value) => {
    setForm(old => ({ ...old, [key]: value }))
    setVerified(false)
  }
  function clearForm() {
    setForm(emptyForm()); setEditId(''); setFile(null); setFileKey(k => k + 1); setVerified(false)
  }
  useEffect(() => {
    let active = true
    fetchCurrentEditor().then(value => { if (active) setUser(value) })
      .catch(() => { if (active) setError('Unable to verify your team session.') })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    setJobs([]); setInventoryReady(false)
    if (user) fetchEditorJobs({ allJobs: user.canManageAllJobs }).then(rows => {
      if (active) { setJobs(rows); setInventoryReady(true) }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [user, reload])
  async function signIn(e) {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true)
    try { setUser(await loginEditor(email.trim(), password)); setPassword('') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function requestReset(e) {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true)
    try {
      await requestPasswordSetup(email)
      setNotice('If the account is eligible, a new password reset link will be sent. Check your inbox and spam folder.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function signOut() {
    setError(''); setNotice(''); setUser(null); clearForm(); setPassword('')
    setNewPassword(''); setConfirmPassword(''); setChangeOpen(false)
    try { await logoutEditor() } catch (err) { setError(err.message) }
  }
  async function changePassword(e) {
    e.preventDefault(); setError(''); setNotice('')
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      await changeEditorPassword(newPassword)
      setNewPassword(''); setConfirmPassword(''); setChangeOpen(false)
      setNotice('Password changed successfully.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  async function submit(e) {
    e.preventDefault(); setError(''); setNotice('')
    if (!verified || !inventoryReady) { setError('Confirm the original vacancy and wait for your jobs to load.'); return }
    const input = { ...form, id: editId, requirements: form.jobPositions, posterFile: file }
    const issue = publicationError(input, jobs, pakistanToday())
    if (issue) { setError(issue); return }
    setBusy(true)
    try {
      const current = await fetchCurrentEditor()
      if (!current || current.id !== user.id) { setUser(null); clearForm(); throw new Error('Your Job Editor access is no longer active.') }
      if (current.canFeatureJobs !== user.canFeatureJobs || current.canManageAllJobs !== user.canManageAllJobs || current.canArchiveJobs !== user.canArchiveJobs) {
        setUser(current); setVerified(false);
        setForm(previous => ({ ...previous, isFeatured: editId ? Boolean(jobs.find(job => job.id === editId)?.isFeatured) : false }));
        throw new Error("Your job-management permission changed. Please review the updated access and try again.")
      }
      const saved = editId ? await editEditorJob(editId, input) : await publishEditorJob(input, { canFeatureJobs: current.canFeatureJobs })
      setJobs(prev => [saved, ...prev.filter(job => job.id !== saved.id)])
      setNotice(editId ? 'Job updated successfully.' : 'Job published successfully.')
      clearForm()
    } catch (err) { setError(err.message || 'Unable to save the job.') } finally { setBusy(false) }
  }
  async function archive(job) {
    if (!user.canArchiveJobs || job.isArchived || !window.confirm('Archive "' + job.title + '"? It will be removed from active listings. Only administrators and authorized job managers can restore it.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      const archived = await archiveEditorJob(job.id)
      setJobs(prev => prev.map(row => row.id === archived.id ? archived : row))
      if (editId === job.id) clearForm()
      setNotice('Job archived successfully.')
    } catch (err) {
      setError(err.message || 'Unable to archive the job.')
    } finally { setBusy(false) }
  }
  async function restore(job) {
    if (!user.canManageAllJobs || !job.isArchived) return
    const issue = publicationError({ ...job, isArchived: false }, jobs, pakistanToday())
    if (issue) { setError(issue); return }
    if (!window.confirm('Restore "' + job.title + '" to active listings? Confirm that the employer notice and application deadline are current.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      const restored = await restoreEditorJob(job.id)
      setJobs(prev => prev.map(row => row.id === restored.id ? restored : row))
      if (editId === job.id) clearForm()
      setNotice('Job restored successfully.')
    } catch (err) { setError(err.message || 'Unable to restore the job.') }
    finally { setBusy(false) }
  }
  function onEdit(job) {
    setForm({ ...emptyForm(), ...job, jobPositions: (job.jobPositions || []).join('\n'), keywords: (job.keywords || []).join('\n') })
    setEditId(job.id); setFile(null); setFileKey(k => k + 1); setVerified(false); setError(''); setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const jobPage = useMemo(() => paginate(jobs.filter(job => (job.title + ' ' + job.organization + ' ' + job.city).toLowerCase().includes(search.toLowerCase())), page, 20), [jobs, search, page])

  if (checking) return <main className="container page-block"><section className="panel" role="status">Checking team session…</section></main>
  if (!user) return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel">
        <h1 className="panel-title">Job Editor Login</h1>
        <p className="panel-intro">Sign in with your individual team account to publish jobs. Administrator accounts use the <a href="#/admin">admin login</a>.</p>
        {hasSupabaseAuthConfig ? <>
          <form className="contact-form" onSubmit={resetOpen ? requestReset : signIn}>
            <label>Email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
            {!resetOpen && <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>}
            <button className="load-more-btn" disabled={busy} type="submit">{busy ? 'Please wait…' : resetOpen ? 'Send Password Reset Link' : 'Sign In'}</button>
          </form>
          <button className="action-btn secondary" type="button" disabled={busy} onClick={() => { setResetOpen(v => !v); setError(''); setNotice(''); setPassword('') }}>{resetOpen ? 'Back to Sign In' : 'Set or reset password'}</button>
        </> : <p className="form-error">Team authentication is not configured.</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </main>
  )
  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel">
        <div className="panel-head-row"><h1 className="panel-title">{user.canManageAllJobs ? "Job Manager Dashboard" : "Job Editor Dashboard"}</h1>
          <div className="admin-toolbar">
            <span>{user.email}</span>
            <button className="action-btn secondary" type="button" disabled={busy} onClick={() => setChangeOpen(v => !v)}>Change Password</button>
            <button className="action-btn secondary" type="button" disabled={busy} onClick={signOut}>Sign Out</button>
          </div>
        </div>
        <p className="panel-intro">{user.canManageAllJobs ? 'You can publish, edit, feature, archive and restore all jobs. Only administrators can permanently delete jobs or manage team access.' : <>Your verified vacancies publish directly. You can update your own postings. Only administrators can delete jobs. {user.canArchiveJobs ? 'You can archive your own postings.' : 'Archiving requires separate administrator-granted permission.'} {user.canFeatureJobs ? 'You can also feature or unfeature your own jobs.' : 'Featured jobs require separate administrator-granted permission.'}</>}</p>
        {changeOpen && <form className="contact-form" onSubmit={changePassword}>
          <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} /></label>
          <button className="load-more-btn" disabled={busy} type="submit">Save Password</button>
        </form>}
      </section>
      <section className="panel">
        <h2 className="panel-title">{editId ? 'Edit Your Job' : 'Publish a Job'}</h2>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}
        {!inventoryReady && <p className="panel-intro">Your job inventory must load before publishing. <button type="button" className="action-btn secondary" disabled={busy} onClick={() => { setError(''); setReload(r => r + 1) }}>Reload Jobs</button></p>}
        <form className="contact-form" onSubmit={submit}>
          <label>Job sector<select value={form.type} onChange={e => update('type', e.target.value)}>
            <option value="government">Government</option><option value="private">Private</option>
          </select></label>
          <label>Employment type<select value={form.employmentType} onChange={e => update('employmentType', e.target.value)}>
            {employmentTypes.map(option => <option key={option}>{option}</option>)}
          </select></label>
          {fields.map(({ key, label, inputType, required }) => <label key={key}>{label}
            <input type={inputType} required={required} value={form[key]} onChange={e => update(key, e.target.value)} />
          </label>)}
          {textAreas.map(({ key, label, required }) => <label key={key}>{label}
            <textarea required={required} value={form[key]} rows={key === 'description' ? 5 : 3} onChange={e => update(key, e.target.value)} />
          </label>)}
          <label>Advertisement poster (optional)
            <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => {
              const chosen = e.target.files?.[0]
              if (!chosen) { setFile(null); return }
              try { validatePosterFile(chosen); setFile(chosen); setVerified(false); setError('') }
              catch (err) { setFile(null); setError(err.message); e.target.value = '' }
            }} />
            <small>JPEG, PNG, WebP or GIF — up to 5 MB.</small>
          </label>
          {form.posterImage && !file && <div className="admin-poster-preview"><img src={form.posterImage} alt="Current job poster" />
            <button className="action-btn secondary" type="button" onClick={() => { update('posterImage', ''); update('posterPath', '') }}>Remove poster from this job</button>
          </div>}
          {file && <label className="checkbox-row"><input type="checkbox" checked={Boolean(form.preservePosterOriginal)} onChange={e => update('preservePosterOriginal', e.target.checked)} /> Keep the original poster file</label>}
          {user.canFeatureJobs && <label className="checkbox-row"><input type="checkbox" checked={Boolean(form.isFeatured)} onChange={e => update("isFeatured", e.target.checked)} /> Mark as Featured Job</label>}
          <label className="checkbox-row"><input type="checkbox" required checked={verified} onChange={e => setVerified(e.target.checked)} />
            I verified the original employer notice, link and application deadline.</label>
          <div className="admin-form-actions">
            <button type="submit" className="load-more-btn" disabled={busy || !inventoryReady || !verified}>{busy ? 'Saving…' : editId ? 'Update Job' : 'Publish Job'}</button>
            {editId && <button className="action-btn secondary" type="button" disabled={busy} onClick={clearForm}>Cancel Edit</button>}
          </div>
        </form>
      </section>
      <section className="panel">
        <h2 className="panel-title">{user.canManageAllJobs ? "All Posted Jobs" : "My Posted Jobs"}</h2>
        {(notice === 'Job archived successfully.' || notice === 'Job restored successfully.') && <p className="form-success" role="status">{notice}</p>}
        {error && <p className="form-error">{error}</p>}
        <label>{user.canManageAllJobs ? "Search all jobs" : "Search your jobs"}<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></label>
        {!jobPage.total && inventoryReady && <p className="panel-intro">No matching posted jobs.</p>}
        <div className="admin-job-list">{jobPage.items.map(job => <article className="admin-job-item" key={job.id}>
          <div><h3>{job.title}</h3><p>{job.organization} | {job.city} | {statusLabels[jobStatus(job)]}{job.isFeatured && !job.isArchived ? " | Featured" : ""}</p></div>
          <div className="admin-job-actions"><a className="action-btn secondary" href={'#/job/' + job.id}>View</a>
            {(!job.isArchived || user.canManageAllJobs) && <button type="button" className="action-btn secondary" disabled={busy} onClick={() => onEdit(job)}>Edit</button>}
            {user.canArchiveJobs && !job.isArchived && <button type="button" className="action-btn secondary" disabled={busy} onClick={() => archive(job)}>Archive Job</button>}
            {user.canManageAllJobs && job.isArchived && <button type="button" className="action-btn secondary" disabled={busy} onClick={() => restore(job)}>Restore Job</button>}
          </div>
        </article>)}</div>
        <RecordPagination label={user.canManageAllJobs ? "All posted jobs" : "My posted jobs"} page={jobPage} onChange={setPage} />
      </section>
    </main>
  )
}
