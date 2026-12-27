const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const ADMIN_SESSION_KEY = 'jobs_hub_admin_session'

function isPlaceholder(value) {
  if (!value) return true
  const trimmed = String(value).trim()
  return trimmed === '...' || /your_|your-project-id|[<>]/i.test(trimmed)
}

const hasSupabaseAuthConfig = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY &&
  !isPlaceholder(SUPABASE_URL) && !isPlaceholder(SUPABASE_ANON_KEY)
)
const isLocalDemo = !hasSupabaseAuthConfig && import.meta.env.DEV === true &&
  import.meta.env.VITE_ENABLE_LOCAL_DEMO === 'true'

// The deployed database already has an administrator allowlist. Query the
// authenticated user's own row under RLS, not any JWT/browser metadata.
async function isJobsAdmin(user, accessToken) {
  if (!user?.id || !accessToken) return false
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
    { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${accessToken}` } }
  )
  if (!response.ok) return false
  const rows = await response.json()
  return Array.isArray(rows) && rows.length === 1 && rows[0]?.user_id === user.id
}

function getStoredAdminSession() {
  try {
    // Do not leave the previous release's persistent JWT in localStorage.
    localStorage.removeItem(ADMIN_SESSION_KEY)
    const session = JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null')
    return session?.user?.id && session.access_token ? session : null
  } catch {
    return null
  }
}

function setStoredAdminSession(session) {
  const expiresAt = Number(session.expires_at) ||
    Math.floor(Date.now() / 1000) + Number(session.expires_in || 0)
  sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ ...session, expires_at: expiresAt }))
}

function clearStoredAdminSession() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY)
  // Remove credentials left by earlier releases.
  localStorage.removeItem(ADMIN_SESSION_KEY)
}

async function requestSession(grant, body) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!response.ok) throw new Error('Admin authentication failed. Please sign in again.')
  const session = await response.json()
  if (!session.access_token || !(await isJobsAdmin(session.user, session.access_token))) {
    clearStoredAdminSession()
    throw new Error('This account is not authorized to administer Pakistan Jobs Hub.')
  }
  return session
}

let refreshInFlight = null
let sessionGeneration = 0

async function getAdminAccessToken() {
  const session = getStoredAdminSession()
  if (!session) return ''
  if (Number(session.expires_at) > Date.now() / 1000 + 60) return session.access_token || ''
  if (!session.refresh_token) {
    clearStoredAdminSession()
    return ''
  }
  if (!refreshInFlight) {
    const generation = sessionGeneration
    refreshInFlight = requestSession('refresh_token', { refresh_token: session.refresh_token })
      .then((refreshed) => {
        if (sessionGeneration !== generation) return ''
        setStoredAdminSession(refreshed)
        return refreshed.access_token
      })
      .catch(() => {
        if (sessionGeneration === generation) clearStoredAdminSession()
        return ''
      })
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

async function loginAdmin(email, password) {
  if (!hasSupabaseAuthConfig) throw new Error('Admin authentication is not configured.')
  const generation = ++sessionGeneration
  clearStoredAdminSession()
  const session = await requestSession('password', { email, password })
  if (sessionGeneration !== generation) throw new Error('Sign-in cancelled.')
  setStoredAdminSession(session)
  return session
}

async function fetchCurrentAdmin() {
  if (!hasSupabaseAuthConfig) return null
  const token = await getAdminAccessToken()
  if (!token) return null
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  })
  if (!response.ok) {
    clearStoredAdminSession()
    return null
  }
  const user = await response.json()
  if (!(await isJobsAdmin(user, token))) {
    clearStoredAdminSession()
    return null
  }
  return user
}

async function logoutAdmin() {
  const token = getStoredAdminSession()?.access_token
  sessionGeneration += 1
  clearStoredAdminSession()
  if (token && hasSupabaseAuthConfig) {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
    })
    if (!response.ok) throw new Error('Signed out locally; server sign-out could not be confirmed.')
  }
}

export {
  hasSupabaseAuthConfig, isLocalDemo, isJobsAdmin, getStoredAdminSession,
  getAdminAccessToken, loginAdmin, fetchCurrentAdmin, logoutAdmin
}
