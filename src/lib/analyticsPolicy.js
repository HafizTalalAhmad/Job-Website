// Fail closed. Only coarse public vacancy categories may cross the analytics boundary.
export const CONSENT_KEY = 'pjh_analytics_consent_v1'
export const readConsent = (storage) => {
  try {
    const choice = storage.getItem(CONSENT_KEY)
    return choice === 'allow' || choice === 'deny' ? choice : null
  } catch { return null }
}
export function writeConsent(storage, choice) {
  if (choice !== 'allow' && choice !== 'deny') return false
  try { storage.setItem(CONSENT_KEY, choice); return true } catch { return false }
}
export function publicCategory(path, search = '', fragment = '', outerSearch = '') {
  if (search || fragment || outerSearch || typeof path !== 'string') return null
  switch (path) {
    case '/': return 'home'
    case '/jobs/all': return 'all_jobs'
    case '/jobs/government': return 'government_jobs'
    case '/jobs/private': return 'private_jobs'
    default: return /^\/job\/[a-z0-9-]{1,80}$/i.test(path) ? 'job_detail' : null
  }
}
export function analyticsEvent({ enabled, consent, category, action }) {
  if (enabled !== true || consent !== 'allow') return null
  if (!['home','all_jobs','government_jobs','private_jobs','job_detail'].includes(category)) return null
  if (action !== 'page_view' && !(action === 'application_click' && category === 'job_detail')) return null
  return { type: 'pjh-analytics-v1', category, action }
}
