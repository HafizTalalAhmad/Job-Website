import { hasSupabaseAuthConfig, getAdminAccessToken } from './supabaseAuth'

const URL_BASE = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const SESSION_KEY = 'jobs_hub_editor_session'

function storedSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
    return session?.user?.id && session.access_token ? session : null
  } catch { return null }
}
function clearSession() { sessionStorage.removeItem(SESSION_KEY) }
function saveSession(session) {
  const expires_at = Number(session.expires_at) || Math.floor(Date.now() / 1000) + Number(session.expires_in || 0)
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at }))
}
function authHeaders(token) {
  return { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
}
async function readJobEditor(user, token) {
  if (!hasSupabaseAuthConfig || !user?.id || !token) return false
  const res = await fetch(URL_BASE + '/rest/v1/job_editors?select=user_id,can_feature_jobs,can_archive_jobs,can_manage_all_jobs&user_id=eq.' + encodeURIComponent(user.id) + '&limit=1', {
    headers: authHeaders(token)
  })
  if (!res.ok) return false
  const rows = await res.json()
  return Array.isArray(rows) && rows.length === 1 && rows[0]?.user_id === user.id ? rows[0] : null
}
async function requestSession(grant, body) {
  if (!hasSupabaseAuthConfig) throw new Error('Team sign-in is unavailable.')
  const response = await fetch(URL_BASE + '/auth/v1/token?grant_type=' + grant, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  if (!response.ok) throw new Error('Sign-in failed. Check your email and password.')
  const session = await response.json()
  const membership = session.access_token && await readJobEditor(session.user, session.access_token)
  if (!membership) {
    throw new Error('This account has not been granted Job Editor access.')
  }
  return { ...session, user: { ...session.user, canFeatureJobs: membership.can_feature_jobs === true || membership.can_manage_all_jobs === true, canArchiveJobs: membership.can_archive_jobs === true || membership.can_manage_all_jobs === true, canManageAllJobs: membership.can_manage_all_jobs === true } }
}
let generation = 0
let refreshInFlight = null
export async function loginEditor(email, password) {
  const current = ++generation
  clearSession()
  const session = await requestSession('password', { email, password })
  if (current !== generation) throw new Error('Sign-in cancelled.')
  saveSession(session)
  return session.user
}
export async function getEditorAccessToken() {
  const session = storedSession()
  if (!session) return ''
  if (Number(session.expires_at) > Date.now() / 1000 + 60) return session.access_token
  if (!session.refresh_token) { clearSession(); return '' }
  if (!refreshInFlight) {
    const current = generation
    refreshInFlight = requestSession('refresh_token', { refresh_token: session.refresh_token }).then((next) => {
      if (current !== generation) return ''
      saveSession(next)
      return next.access_token
    }).catch(() => {
      if (current === generation) clearSession()
      return ''
    }).finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}
export async function fetchCurrentEditor() {
  if (!hasSupabaseAuthConfig) return null
  const token = await getEditorAccessToken()
  if (!token) return null
  const current = generation
  const response = await fetch(URL_BASE + '/auth/v1/user', { headers: authHeaders(token) })
  const user = response.ok ? await response.json() : null
  const membership = user && await readJobEditor(user, token)
  if (current !== generation) return null
  if (!membership) { clearSession(); return null }
  return { ...user, canFeatureJobs: membership.can_feature_jobs === true || membership.can_manage_all_jobs === true, canArchiveJobs: membership.can_archive_jobs === true || membership.can_manage_all_jobs === true, canManageAllJobs: membership.can_manage_all_jobs === true }
}
export async function logoutEditor() {
  const token = storedSession()?.access_token
  generation++
  clearSession()
  if (!token || !hasSupabaseAuthConfig) return
  const response = await fetch(URL_BASE + '/auth/v1/logout?scope=local', { method: 'POST', headers: authHeaders(token) })
  if (!response.ok) throw new Error('Signed out locally; server sign-out could not be confirmed.')
}
export async function changeEditorPassword(password) {
  if (typeof password !== 'string' || password.length < 12) throw new Error('Choose at least 12 characters.')
  const user = await fetchCurrentEditor()
  const token = await getEditorAccessToken()
  if (!user || !token) throw new Error('Sign in again to change your password.')
  const res = await fetch(URL_BASE + '/auth/v1/user', {
    method: 'PUT', headers: authHeaders(token), body: JSON.stringify({ password })
  })
  if (!res.ok) throw new Error('Password change was not accepted. Sign in again or contact your administrator.')
}
export async function editorRequest(path, options = {}) {
  const token = await getEditorAccessToken()
  if (!token) throw new Error('Team sign-in required.')
  const res = await fetch(URL_BASE + '/rest/v1/' + path, { ...options, headers: { ...authHeaders(token), ...options.headers } })
  if (!res.ok) throw new Error('Editor request rejected. Confirm your access and try again.')
  return res.json()
}

async function adminRequest(path, options = {}) {
  const token = await getAdminAccessToken()
  if (!token) throw new Error('Administrator sign-in required.')
  const res = await fetch(URL_BASE + '/rest/v1/' + path, { ...options, headers: { ...authHeaders(token), ...options.headers } })
  if (!res.ok) throw new Error('Team access request rejected. Confirm the user exists and has not already been added.')
  return res.json()
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function listJobEditors() {
  const rows = []
  let cursor = ''
  for (let i = 0; i < 100; i++) {
    const batch = await adminRequest('job_editors?select=user_id,display_name,created_at,can_feature_jobs,can_archive_jobs,can_manage_all_jobs&order=user_id.asc&limit=250' + (cursor ? '&user_id=gt.' + cursor : ''))
    if (!Array.isArray(batch)) throw new Error('Invalid team response.')
    if (!batch.length) return rows
    rows.push(...batch)
    const next = batch.at(-1).user_id
    if (!UUID.test(next) || next === cursor) throw new Error('Invalid team pagination.')
    cursor = next
  }
  throw new Error('Team list exceeded its safety limit.')
}
export async function grantJobEditor(userId, name) {
  const id = String(userId).trim()
  const display_name = String(name).trim()
  if (!UUID.test(id) || !display_name || display_name.length > 100) throw new Error('Enter a valid Supabase User UID and team member name.')
  const rows = await adminRequest('job_editors', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ user_id: id, display_name })
  })
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Grant not confirmed.')
  return rows[0]
}
export async function revokeJobEditor(userId) {
  if (!UUID.test(userId)) throw new Error('Invalid User UID.')
  const rows = await adminRequest('job_editors?user_id=eq.' + encodeURIComponent(userId), {
    method: 'DELETE', headers: { Prefer: 'return=representation' }
  })
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Removal not confirmed.')
}

export async function setJobEditorFeaturedAccess(userId, enabled) {
  if (!UUID.test(userId) || typeof enabled !== 'boolean') throw new Error('Invalid editor permission.')
  const rows = await adminRequest('job_editors?user_id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ can_feature_jobs: enabled })
  })
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].user_id !== userId || rows[0].can_feature_jobs !== enabled) {
    throw new Error('Featured access change not confirmed.')
  }
  return rows[0]
}

export async function setJobEditorArchiveAccess(userId, enabled) {
  if (!UUID.test(userId) || typeof enabled !== 'boolean') throw new Error('Invalid editor permission.')
  const rows = await adminRequest('job_editors?user_id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ can_archive_jobs: enabled })
  })
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].user_id !== userId || rows[0].can_archive_jobs !== enabled) {
    throw new Error('Archive access change not confirmed.')
  }
  return rows[0]
}

export async function setJobEditorManagerAccess(userId, enabled) {
  if (!UUID.test(userId) || typeof enabled !== 'boolean') throw new Error('Invalid editor permission.')
  const rows = await adminRequest('job_editors?user_id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ can_manage_all_jobs: enabled })
  })
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].user_id !== userId || rows[0].can_manage_all_jobs !== enabled) {
    throw new Error('Job manager access change not confirmed.')
  }
  return rows[0]
}
