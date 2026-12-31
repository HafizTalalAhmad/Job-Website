import { jobStatus, pakistanToday, safeApplyUrl, duplicateKey } from '../src/utils/jobQuality.js'

export const origin = 'https://pakistanjobservice.com'
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const jsonScript = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
const clean = value => typeof value === 'string' ? value.trim() : ''
const normalized = value => clean(value).toLowerCase().replace(/\s+/g, ' ')
const textList = value => (Array.isArray(value) ? value : clean(value).split('\n')).map(clean).filter(Boolean)
const safeId = value => /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(String(value ?? '')) && !['government','private'].includes(value.toLowerCase())
const detailPath = job => '/vacancies/' + job.id + '/'
const livePath = job => '/#/job/' + encodeURIComponent(job.id)
const absolute = path => origin + path
const orgLabel = job => clean(job.organization)
const location = job => [job.city, job.province, job.country].map(clean).filter(Boolean).join(', ')
const paragraphs = value => clean(value).split(/\n\s*\n/).filter(Boolean).map(p => '<p>' + escapeHtml(p).replace(/\n/g, '<br>') + '</p>').join('')
const link = (href, title, css = '') => '<a href="' + escapeHtml(href) + '"' + (css ? ' class="' + css + '"' : '') + '>' + escapeHtml(title) + '</a>'

export function mapJob(row) {
  return {
    id: String(row.id ?? ''), title: clean(row.title), organization: clean(row.organization),
    city: clean(row.city), province: clean(row.province), country: clean(row.country),
    type: clean(row.type), employmentType: clean(row.employment_type), source: clean(row.source),
    postDate: row.post_date, deadline: row.deadline, summary: clean(row.summary),
    description: clean(row.description), jobPositions: textList(row.job_positions || row.requirements),
    applyProcedure: clean(row.apply_procedure), applyLink: clean(row.apply_link),
    isArchived: row.is_archived !== false
  }
}

export function eligibleJobs(rows, today = pakistanToday()) {
  const ids = new Set(), duplicates = new Set()
  return rows.map(mapJob).filter(job => {
    if (!safeId(job.id) || jobStatus(job, today) !== 'open' ||
      !['government','private'].includes(job.type) || !job.description || !job.applyProcedure ||
      !job.source || !job.city || !job.country || ids.has(job.id) ||
      duplicates.has(duplicateKey(job))) return false
    ids.add(job.id); duplicates.add(duplicateKey(job))
    return true
  }).sort((a,b) => b.postDate.localeCompare(a.postDate) || a.id.localeCompare(b.id))
}

const knownCity = value => {
  const city = normalized(value)
  return city.length > 1 && !/^(?:n\/?a|unknown|not specified|pakistan|all pakistan|nationwide|various(?: cities| locations)?|multiple(?: cities| locations)?|anywhere|remote|tbd)$/.test(city) && /[\p{L}]/u.test(city)
}

const employmentTypes = {'full time':'FULL_TIME','part time':'PART_TIME','contract':'CONTRACTOR','internship':'INTERN'}
export function jobSchema(job, today = pakistanToday()) {
  // Only a single unambiguous role with known Pakistan work location gets JobPosting.
  // A combined recruitment notice may still receive a crawlable HTML page.
  if (jobStatus(job, today) !== 'open' || !job.description || !knownCity(job.city) || !job.applyProcedure ||
      !['pakistan','in pakistan','pk'].includes(normalized(job.country)) ||
      normalized(job.employmentType) === 'remote' ||
      job.jobPositions.length > 1 || (job.jobPositions.length === 1 && normalized(job.jobPositions[0]) !== normalized(job.title))) return null
  const address = {'@type':'PostalAddress', addressLocality:job.city, addressCountry:'PK'}
  if (job.province) address.addressRegion = job.province
  const schema = {
    '@context':'https://schema.org', '@type':'JobPosting', title:job.title,
    description: paragraphs(job.description) + '<h2>Application procedure</h2>' + paragraphs(job.applyProcedure),
    datePosted:job.postDate, validThrough:job.deadline + 'T23:59:59+05:00',
    hiringOrganization:{'@type':'Organization',name:job.organization},
    jobLocation:{'@type':'Place',address},
    identifier:{'@type':'PropertyValue',name:'Pakistan Jobs Hub',value:job.id},
    url:absolute(detailPath(job))
  }
  const employment = employmentTypes[normalized(job.employmentType)]
  if (employment) schema.employmentType = employment
  return schema
}

const css = `*{box-sizing:border-box}body{margin:0;background:#f4f6f8;color:#162b25;font:16px/1.6 system-ui,sans-serif}header{background:#0b5730;color:white}header a{color:white}nav,main,footer{max-width:960px;margin:auto;padding:1.25rem}nav{display:flex;flex-wrap:wrap;gap:1rem;align-items:center}nav strong{font-size:1.2rem;margin-right:auto}a{color:#075d38;text-underline-offset:.2em}h1{font-size:clamp(1.7rem,5vw,2.5rem);line-height:1.2;margin:.5em 0}h2{line-height:1.3;font-size:1.35rem}section,article{background:white;border:1px solid #d9e1df;border-radius:12px;padding:clamp(1rem,4vw,2rem);margin:1.2rem 0;overflow-wrap:anywhere}ul{padding-left:1.4rem}li{margin:.5rem 0}dt{font-weight:700}dd{margin:0 0 1em}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem}time{font-variant-numeric:tabular-nums}.button{display:inline-block;background:#0b5730;color:white;border-radius:6px;padding:.65em 1em;font-weight:700;margin-top:.5em}.note,footer{color:#4c5e55;font-size:.92rem}footer{border-top:1px solid #d9e1df}a:focus-visible{outline:3px solid #e8b71f;outline-offset:3px}`

export function page({title, description, path, body, schema, index = true}) {
  const fullTitle = title + ' | Pakistan Jobs Hub'
  const url = absolute(path)
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeHtml(fullTitle) + '</title><meta name="description" content="' + escapeHtml(description) + '">' +
    '<link rel="canonical" href="' + escapeHtml(url) + '">' +
    '<meta property="og:type" content="website"><meta property="og:title" content="' + escapeHtml(fullTitle) + '">' +
    '<meta property="og:description" content="' + escapeHtml(description) + '"><meta property="og:url" content="' + escapeHtml(url) + '">' +
    (!index ? '<meta name="robots" content="noindex,follow">' : '') +
    (schema ? '<script type="application/ld+json">' + jsonScript(schema) + '</script>' : '') +
    '<style>' + css + '</style></head><body><header><nav><strong>' + link('/', 'Pakistan Jobs Hub') +
    '</strong>' + link('/vacancies/', 'Vacancies') + link('/#/jobs/government', 'Government jobs') + link('/#/jobs/private', 'Private jobs') + link('/career-guides/', 'Career guides') +
    '</nav></header><main>' + body + '</main><footer>' + link('/about/','About') + ' · ' + link('/contact/','Contact') + ' · ' +
    link('/#/privacy','Privacy') + ' · ' + link('/#/terms','Terms') + '<p>Pakistan Jobs Hub is an independent job information service, not a hiring authority.</p></footer><script type="module" src="/pjh-aggregate.js"></script></body></html>\n'
}

function detail(job, today) {
  const description = (job.summary || job.description).replace(/\s+/g,' ').slice(0,155)
  const body = '<p>' + link('/vacancies/','All vacancies') + '</p><article><h1>' + escapeHtml(job.title) + '</h1><p>' +
    escapeHtml(orgLabel(job)) + ' · ' + escapeHtml(location(job)) + '</p><dl><div><dt>Posted</dt><dd><time datetime="' +
    job.postDate + '">' + job.postDate + '</time></dd></div><div><dt>Closing date (Pakistan time)</dt><dd><time datetime="' +
    job.deadline + '">' + job.deadline + '</time></dd></div><div><dt>Source</dt><dd>' + escapeHtml(job.source) + '</dd></div>' +
    (job.employmentType ? '<div><dt>Employment type</dt><dd>' + escapeHtml(job.employmentType) + '</dd></div>' : '') + '</dl>' +
    (job.summary && job.summary !== job.description ? paragraphs(job.summary) : '') + '<h2>Job details</h2>' + paragraphs(job.description) +
    (job.jobPositions.length ? '<h2>Advertised positions</h2><ul>' + job.jobPositions.map(p=>'<li>'+escapeHtml(p)+'</li>').join('')+'</ul>' : '') +
    '<h2>Application procedure</h2>' + paragraphs(job.applyProcedure) +
    '<p class="note">Listed in the public index on ' + today + '. Check the live vacancy and official notice for updates, eligibility and closing times before applying.</p>' +
    link(livePath(job),'Check current status and apply','button') +
    '<p>Original application source: ' + escapeHtml(new URL(safeApplyUrl(job.applyLink)).hostname) + '</p></article>'
  return page({title:job.title+' — '+job.organization, description, path:detailPath(job), body, schema:jobSchema(job,today)})
}

function listing(jobs, today, type = '') {
  const label = type === 'government' ? 'Government jobs in Pakistan' : type === 'private' ? 'Private jobs in Pakistan' : 'Current vacancies in Pakistan'
  const path = '/vacancies/' + (type ? type+'/' : '')
  const filtered = type ? jobs.filter(j=>j.type===type) : jobs
  const intro = type === 'government' ? 'Browse public-sector vacancy notices. Confirm the official advertisement, eligibility, quota and application requirements before applying.' :
    type === 'private' ? 'Browse private-sector vacancies. Confirm the employer and original application procedure before sharing personal information.' :
    'Browse published vacancies from Pakistan Jobs Hub. Check each original notice and its closing date before applying.'
  const list = filtered.length ? '<ul>' + filtered.map(job => '<li>' + link(detailPath(job),job.title) +
    ' — ' + escapeHtml(job.organization) + ', ' + escapeHtml(location(job)) +
    ' · closes <time datetime="'+job.deadline+'">'+job.deadline+'</time></li>').join('') + '</ul>' :
    '<p>No current vacancies in this category are available in the index. Please check the live listings for newly published notices.</p>'
  const body = '<h1>' + label + '</h1><p>' + intro + '</p><p class="note">Index refreshed ' + today + ' (Pakistan time).</p>' +
    '<section><h2>Published vacancies</h2><div id="live-vacancy-index" data-sector="' + type + '">' + list + '</div>' +
    '<p class="note" id="live-vacancy-status" role="status"></p>' + link('/#/jobs/'+(type||'all'),'Browse and filter live listings','button') +
    '</section><section><h2>Browse by sector</h2><p>' + link('/vacancies/government/','Government vacancies') + ' · ' +
    link('/vacancies/private/','Private vacancies') + '</p><p>Always use the original employer application link. Pakistan Jobs Hub does not accept applications on employers’ behalf.</p></section><script type="module" src="/vacancy-index/scripts/live-index.mjs"></script>'
  return {path, html:page({title:label,description:intro,path,body,index:filtered.length>0}), index:filtered.length>0}
}

export function generatePages(rows, today = pakistanToday(), extraPages = []) {
  const jobs = eligibleJobs(rows, today)
  const pages = [listing(jobs,today), listing(jobs,today,'government'), listing(jobs,today,'private'),
    ...jobs.map(job=>({path:detailPath(job),html:detail(job,today),index:true})), ...extraPages]
  const urls = ['/', ...pages.filter(p=>p.index).map(p=>p.path)]
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(path=>'  <url><loc>'+escapeHtml(absolute(path))+'</loc></url>').join('\n')+'\n</urlset>\n'
  return {pages,sitemap,jobCount:jobs.length}
}

export function adsTxt(publisherId) {
  if (!publisherId) return ''
  if (!/^pub-\d{16}$/.test(publisherId)) throw new Error('ADSENSE_PUBLISHER_ID must be the verified pub- followed by 16 digits.')
  return 'google.com, ' + publisherId + ', DIRECT, f08c47fec0942fa0\n'
}

// The token is inert ownership-verification metadata, not a tracking tag.
// Never insert an unset, placeholder or unvalidated token into public HTML.
export function withSearchConsoleVerification(html, token) {
  if (!token) return html
  if (!/^[A-Za-z0-9_-]{20,250}$/.test(token)) throw new Error('SEARCH_CONSOLE_VERIFICATION must contain only the verified meta-tag content.')
  if (!/<\/head>/i.test(html)) throw new Error('Homepage has no closing head element.')
  if (/name=["']google-site-verification["']/i.test(html)) throw new Error('Homepage already contains a Google verification tag.')
  return html.replace(/<\/head>/i, '<meta name="google-site-verification" content="'+token+'">\n</head>')
}

// Inert AdSense ownership metadata; no script, cookie or advertising request.
export function withAdSenseVerification(html, publisherId) {
  if (!publisherId) return html
  adsTxt(publisherId) // enforce the same validated publisher identifier
  if (!/<\/head>/i.test(html)) throw new Error('Page has no closing head element.')
  if (/name=["']google-adsense-account["']/i.test(html)) throw new Error('Page already contains an AdSense verification tag.')
  return html.replace(/<\/head>/i, '<meta name="google-adsense-account" content="ca-'+publisherId+'">\n</head>')
}
