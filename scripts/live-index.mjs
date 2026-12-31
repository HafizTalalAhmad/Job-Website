import { eligibleJobs } from './seo.mjs'
import { fetchIndexRows } from './index-data.mjs'
import { pakistanToday } from '../src/utils/jobQuality.js'

// Export pure helpers for regression tests. Render only via textContent/DOM APIs.
export function currentIndexJobs(rows, sector, today = pakistanToday()) {
  return eligibleJobs(rows,today).filter(job => !sector || job.type === sector)
}
export function renderIndex(container, jobs, doc = document) {
  if (!jobs.length) {
    const empty = doc.createElement('p')
    empty.textContent = 'No current vacancies in this category.'
    container.replaceChildren(empty)
    return
  }
  const list = doc.createElement('ul')
  for (const job of jobs) {
    const item = doc.createElement('li')
    const anchor = doc.createElement('a')
    // A newly published job may not yet have a static SEO detail page.
    anchor.href = '/#/job/' + encodeURIComponent(job.id)
    anchor.textContent = job.title
    const time = doc.createElement('time')
    time.dateTime = job.deadline
    time.textContent = job.deadline
    item.append(anchor, ' — ' + [job.organization, job.city, job.province, job.country].filter(Boolean).join(', ') + ' · closes ', time)
    list.append(item)
  }
  container.replaceChildren(list)
}
async function start() {
  const container = document.getElementById('live-vacancy-index')
  const status = document.getElementById('live-vacancy-status')
  if (!container || !status) return
  let pending = false
  async function refresh() {
    if (pending || document.visibilityState === 'hidden') return
    pending = true
    try {
      const {default:config} = await import('./config.mjs')
      const rows = await fetchIndexRows(config)
      const jobs = currentIndexJobs(rows,container.dataset.sector)
      renderIndex(container,jobs)
      status.textContent = 'Live listings refreshed just now (Pakistan time).'
    } catch {
      status.textContent = 'Live refresh unavailable. The last available listings are shown; check the main listings for current status.'
    } finally { pending = false }
  }
  await refresh()
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  window.setInterval(refresh,60000)
}
if (typeof document !== 'undefined') void start()
