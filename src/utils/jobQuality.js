// Job deadlines are calendar dates in Pakistan, inclusive of the closing date.
export function pakistanToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now)
  const get = (name) => parts.find((part) => part.type === name).value
  return [get('year'), get('month'), get('day')].join('-')
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const normalize = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')

export function safeApplyUrl(value) {
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        !url.hostname.includes('.') || /(^|\.)(example\.(com|org|net)|invalid|localhost|test)$/.test(url.hostname)) return ''
    return url.href
  } catch { return '' }
}

export function placeholderJob(job) {
  return !normalize(job.title) || !normalize(job.organization) ||
    ['abc', 'test', 'demo', 'sample', 'title job it', 'test job'].includes(normalize(job.title)) ||
    ['abc', 'company abc', 'test', 'demo', 'sample'].includes(normalize(job.organization))
}

export function jobStatus(job, today = pakistanToday()) {
  if (placeholderJob(job)) return 'needs-review'
  if (!validDate(job.postDate) || !validDate(job.deadline) || job.deadline < job.postDate) return 'needs-review'
  if (job.isArchived) return 'archived'
  if (job.deadline < today) return 'expired'
  if (job.postDate > today || !safeApplyUrl(job.applyLink)) return 'needs-review'
  return 'open'
}

export const statusLabels = {
  open: 'Open', expired: 'Applications closed', archived: 'Archived', 'needs-review': 'Needs review'
}

export function duplicateKey(job) {
  return [job.title, job.organization, job.city, job.deadline].map(normalize).join('|')
}

export function publicationError(job, otherJobs = [], today = pakistanToday()) {
  if (job.isArchived) return ''
  if (jobStatus(job, today) !== 'open') return 'Check the job title, employer, original application URL and dates. Active vacancies must have a current deadline and a valid posting date.'
  if (otherJobs.some((other) => !other.isArchived && (!job.id || other.id !== job.id) && duplicateKey(other) === duplicateKey(job))) {
    return 'A job with the same title, employer, city and deadline already exists. Edit that record instead.'
  }
  return ''
}

/** Order open vacancies in the same sector by relevance, then recency. */
export function rankRelatedJobs(current, candidates, today, limit = 6) {
  const matches = (item, field) => normalize(current[field]) !== '' && normalize(current[field]) === normalize(item[field])
  const priority = item => ['organization', 'category', 'city', 'province'].findIndex(field => matches(item, field))
  const score = item => { const rank = priority(item); return rank === -1 ? 4 : rank }
  const unique = new Map(candidates.filter(item => item.id !== current.id &&
    item.type === current.type && jobStatus(item, today) === 'open').map(item => [item.id, item]))
  return [...unique.values()].sort((a, b) => score(a) - score(b) ||
    b.postDate.localeCompare(a.postDate) || a.id.localeCompare(b.id)).slice(0, limit)
}
