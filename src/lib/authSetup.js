// Supabase returns invite and recovery sessions in the URL fragment. Consume
// them before HashRouter renders, so tokens never become a navigation route.
const PROJECT_URL = import.meta.env?.VITE_SUPABASE_URL
const PUBLISHABLE_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY
const SITE_URL = 'https://pakistanjobservice.com/'

export function parseAuthRedirect(hash, search = '') {
  const fragment = String(hash || '').replace(/^#/, '')
  if (fragment.startsWith('/')) return null
  const values = new URLSearchParams(fragment)
  const query = new URLSearchParams(search)
  const error = values.get('error') || values.get('error_code') || query.get('error') || query.get('error_code')
  const type = values.get('type')
  const token = values.get('access_token')
  if (error) return { kind: 'expired', token: '' }
  if (!token && !['invite', 'recovery'].includes(type)) return null
  if (!['invite', 'recovery'].includes(type)) return { kind: 'sign-in', token: '' }
  if (!token || token.length > 16384) return { kind: 'expired', token: '' }
  return { kind: type, token }
}
export function consumeAuthRedirect(location, history, options = {}) {
  const parsed = parseAuthRedirect(location.hash, location.search)
  if (!parsed) return null
  // Do not carry auth errors, token values, or unrelated query parameters
  // into history, analytics, or other components.
  history.replaceState(null, '', location.pathname + '#/account-setup')
  return makePasswordSetup(parsed, options)
}
function config(options = {}) {
  return {
    base: options.base || PROJECT_URL,
    key: options.key || PUBLISHABLE_KEY,
    // Native Window.fetch must not be invoked with the config object as its receiver.
    request: options.request || ((input, init) => globalThis.fetch(input, init))
  }
}
function validatedConfig(options) {
  const cfg = config(options)
  if (!cfg.base || !cfg.key) throw new Error('Account authentication is unavailable. Contact the website administrator.')
  return cfg
}
export function makePasswordSetup(parsed, options = {}) {
  let token = parsed.token || ''
  const kind = parsed.kind
  let verifiedId = ''
  function clear() { token = ''; verifiedId = '' }
  function headers(cfg) {
    if (!token) throw new Error('This link has expired. Request a new password setup link.')
    return { apikey: cfg.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  }
  async function verify() {
    const cfg = validatedConfig(options)
    const response = await cfg.request(cfg.base + '/auth/v1/user', { headers: headers(cfg) })
    if (!response.ok) { clear(); throw new Error('This link is invalid or expired. Request a new password reset link.') }
    const user = await response.json()
    if (!user?.id || !user?.email) { clear(); throw new Error('Unable to verify this account.') }
    if (verifiedId && user.id !== verifiedId) { clear(); throw new Error('Account verification failed.') }
    verifiedId = user.id
    return { id: user.id, email: user.email }
  }
  async function savePassword(password) {
    if (!['invite', 'recovery'].includes(kind) || !verifiedId) throw new Error('Open a valid invitation or password recovery link first.')
    if (typeof password !== 'string' || password.length < 12) throw new Error('Choose a password of at least 12 characters.')
    const cfg = validatedConfig(options)
    await verify()
    const h = headers(cfg)
    const response = await cfg.request(cfg.base + '/auth/v1/user', {
      method: 'PUT', headers: h, body: JSON.stringify({ password })
    })
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) { clear(); throw new Error('Your link expired. Request a new password reset link.') }
      throw new Error('The password was not accepted. Try a stronger password or request a fresh link.')
    }
    // The password is saved. A logout failure must not misreport that write.
    clear()
    try {
      const logout = await cfg.request(cfg.base + '/auth/v1/logout?scope=local', { method: 'POST', headers: h })
      return { signedOut: logout.ok || logout.status === 401 }
    } catch { return { signedOut: false } }
  }
  return { kind, verify, savePassword, clear }
}

export async function requestPasswordSetup(email, options = {}) {
  const address = String(email || '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) throw new Error('Enter your account email address.')
  const cfg = validatedConfig(options)
  const response = await cfg.request(cfg.base + '/auth/v1/recover?redirect_to=' + encodeURIComponent(SITE_URL), {
    method: 'POST',
    headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: address })
  })
  if (!response.ok) throw new Error('The reset email could not be requested now. Wait a few minutes and try again, or ask your administrator to send a recovery link.')
  // Do not confirm that an email address exists in the project.
  return true
}
