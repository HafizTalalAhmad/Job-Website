import { getAdminAccessToken, isLocalDemo } from './supabaseAuth'
import { rankRelatedJobs } from '../utils/jobQuality'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const SUPABASE_POSTER_BUCKET = import.meta.env.VITE_SUPABASE_POSTER_BUCKET || 'job-posters'
const LOCAL_JOBS_KEY = 'jobs_hub_local_public_jobs'
const LOCAL_CONTACTS_KEY = 'jobs_hub_local_contact_messages'
const LOCAL_SUBSCRIBERS_KEY = 'jobs_hub_local_subscribers'

function isPlaceholder(value) {
  if (!value) return true
  const trimmed = String(value).trim()
  const lower = trimmed.toLowerCase()
  return (
    trimmed === '...' ||
    lower.includes('your_') ||
    lower.includes('your-project-id') ||
    trimmed.includes('<') ||
    trimmed.includes('>')
  )
}

const hasSupabaseConfig = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  !isPlaceholder(SUPABASE_URL) &&
  !isPlaceholder(SUPABASE_ANON_KEY)
)

function requireLocalDemo() {
  if (!isLocalDemo) throw new Error('The website database is not configured. Please try again later.')
}

const POSTER_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const MAX_POSTER_BYTES = 5 * 1024 * 1024

function validatePosterFile(file) {
  if (!file || !POSTER_TYPES[file.type] || file.size <= 0 || file.size > MAX_POSTER_BYTES) {
    throw new Error('Choose a JPEG, PNG, WebP or GIF image of no more than 5 MB.')
  }
}

function validateHttpUrl(value) {
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error()
    return url.href
  } catch {
    throw new Error('Enter a valid HTTP or HTTPS application URL.')
  }
}

// Only existing poster objects from this project's own public bucket may be referenced.
function trustedPosterReference(image, path = '') {
  if (!image && !path) return { posterImage: '', posterPath: '' }
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_POSTER_BUCKET}/`
  if (typeof image !== 'string' || !image.startsWith(prefix)) throw new Error('Upload a poster from your device or use a poster from this website.')
  const objectPath = image.slice(prefix.length)
  if (!/^(posters|editors)\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(objectPath) ||
      (path && path !== objectPath)) throw new Error('Invalid poster storage reference.')
  return { posterImage: image, posterPath: objectPath }
}

function safePosterImage(image, path) {
  try { return trustedPosterReference(image, path).posterImage } catch { return '' }
}

function headers() {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json'
  }
}

async function protectedHeaders(getAccessToken = getAdminAccessToken) {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('Admin login required. Sign in to continue.')
  }

  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  }
}

function normalizeRequirements(requirements) {
  if (Array.isArray(requirements)) return requirements.filter(Boolean)
  if (typeof requirements === 'string') {
    return requirements
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  }
  return []
}

function normalizeKeywords(keywords) {
  if (Array.isArray(keywords)) return keywords.filter(Boolean)
  if (typeof keywords === 'string') {
    return keywords
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  }
  return []
}

function composeLocation(city, province, country) {
  return [city, province, country].filter(Boolean).join(', ')
}

function mapRowToJob(row) {
  const positions = normalizeRequirements(row.job_positions || row.requirements)
  return {
    id: String(row.id),
    title: row.title,
    organization: row.organization,
    location: row.location,
    city: row.city,
    province: row.province || '',
    country: row.country || 'In Pakistan',
    category: row.category,
    industry: row.industry,
    type: row.type,
    employmentType: row.employment_type || '',
    source: row.source,
    postDate: row.post_date,
    deadline: row.deadline,
    summary: row.summary,
    description: row.description,
    requirements: positions,
    jobPositions: positions,
    applyProcedure: row.apply_procedure,
    applyLink: row.apply_link,
    keywords: normalizeKeywords(row.keywords),
    posterImage: safePosterImage(row.poster_image || row.poster_url || '', row.poster_path || ''),
    posterPath: row.poster_path || '',
    isArchived: Boolean(row.is_archived),
    isFeatured: Boolean(row.is_featured)
  }
}

function readLocalJobs() {
  try {
    const raw = localStorage.getItem(LOCAL_JOBS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalJobs(jobs) {
  localStorage.setItem(LOCAL_JOBS_KEY, JSON.stringify(jobs))
}

function readLocalCollection(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalCollection(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

function mapInputToLocalJob(jobInput) {
  const positions = normalizeRequirements(jobInput.jobPositions || jobInput.requirements)
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: jobInput.title,
    organization: jobInput.organization,
    location: jobInput.location || composeLocation(jobInput.city, jobInput.province || '', jobInput.country || 'In Pakistan'),
    city: jobInput.city,
    province: jobInput.province || '',
    country: jobInput.country || 'In Pakistan',
    category: jobInput.category,
    industry: jobInput.industry,
    type: jobInput.type,
    employmentType: jobInput.employmentType || '',
    source: jobInput.source || 'Website',
    postDate: jobInput.postDate,
    deadline: jobInput.deadline,
    summary: jobInput.summary,
    description: jobInput.description,
    requirements: positions,
    jobPositions: positions,
    applyProcedure: jobInput.applyProcedure,
    applyLink: jobInput.applyLink,
    keywords: normalizeKeywords(jobInput.keywords),
    posterImage: jobInput.posterImage || '',
    posterPath: jobInput.posterPath || '',
    isArchived: Boolean(jobInput.isArchived),
    isFeatured: Boolean(jobInput.isFeatured)
  }
}

const POSTER_OPTIMIZE_THRESHOLD = 256 * 1024
const POSTER_MAX_EDGE = 2800
const POSTER_MIN_SAVING = 0.20

// Re-encode large static JPEG/PNG posters at high quality using only local
// browser APIs. Skip animated formats, small files, unsupported browsers,
// and any result that is not materially smaller. No extra service or upload.
async function optimizePosterFile(file, options = {}) {
  if (!file || file.size <= POSTER_OPTIMIZE_THRESHOLD || !['image/jpeg', 'image/png'].includes(file.type)) return file
  const decode = options.decode || (typeof createImageBitmap === 'function' ? createImageBitmap : null)
  const makeCanvas = options.makeCanvas || (typeof document !== 'undefined' ? () => document.createElement('canvas') : null)
  const FileType = options.FileType || (typeof File !== 'undefined' ? File : null)
  if (!decode || !makeCanvas || !FileType) return file
  let bitmap
  try {
    if (file.type === 'image/png') {
      // Preserve animated PNGs. acTL appears before the first IDAT, so parse
      // chunk headers rather than scanning arbitrary compressed bytes.
      const buffer = new DataView(await file.arrayBuffer())
      for (let pos = 8; pos + 12 <= buffer.byteLength;) {
        const length = buffer.getUint32(pos)
        const type = buffer.getUint32(pos + 4)
        if (type === 0x6163544c) return file // acTL
        if (type === 0x49444154) break // IDAT
        if (length > buffer.byteLength - pos - 12) return file
        pos += 12 + length
      }
    }
    bitmap = await decode(file)
    if (!bitmap.width || !bitmap.height) return file
    const scale = Math.min(1, POSTER_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const canvas = makeCanvas()
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.92))
    if (!blob || blob.type !== 'image/webp' || !blob.size || blob.size >= file.size * (1 - POSTER_MIN_SAVING)) return file
    return new FileType([blob], (file.name || 'poster').replace(/\.[^./]+$/, '') + '.webp', { type: blob.type })
  } catch {
    return file
  } finally {
    bitmap?.close?.()
  }
}

async function uploadPosterImage(file, { preserveOriginal = false, getAccessToken, editor = false } = {}) {
  validatePosterFile(file)

  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve({ posterImage: reader.result || '', posterPath: '' })
      reader.onerror = () => reject(new Error('Unable to read poster image.'))
      reader.readAsDataURL(file)
    })
  }

  if (!preserveOriginal) file = await optimizePosterFile(file)
  validatePosterFile(file)
  const extension = POSTER_TYPES[file.type]
  const path = `${editor ? "editors" : "posters"}/${crypto.randomUUID()}.${extension}`
  const uploadResponse = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${SUPABASE_POSTER_BUCKET}/${path}`,
    {
      method: 'POST',
      headers: {
        ...(await protectedHeaders(getAccessToken)),
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'false'
      },
      body: file
    }
  )

  if (!uploadResponse.ok) {
    const message = await uploadResponse.text()
    throw new Error(message || `Failed to upload poster image: ${uploadResponse.status}`)
  }

  return {
    posterImage: `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_POSTER_BUCKET}/${path}`,
    posterPath: path
  }
}

async function deletePosterImage(path) {
  if (!path || !hasSupabaseConfig) return true

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${SUPABASE_POSTER_BUCKET}`,
    {
      method: 'DELETE',
      headers: await protectedHeaders(),
      body: JSON.stringify({ prefixes: [path] })
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to delete poster image: ${response.status}`)
  }

  return true
}

// Never remove a poster until the database change succeeds, and never
// delete a poster still referenced by another job.
async function cleanupUnreferencedPoster(path) {
  if (!path) return
  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/jobs_public?select=id&poster_path=eq.${encodeURIComponent(path)}&limit=1`,
      { headers: await protectedHeaders() }
    )
    if (!response.ok) throw new Error('Unable to verify poster references.')
    const rows = await response.json()
    if (rows.length === 0) await deletePosterImage(path)
  } catch {
    console.warn('Poster cleanup deferred; the saved job has not been reverted.')
  }
}

// Fetch stable ID-ordered batches instead of the configured REST row limit.
// Public browsing requests only potentially open jobs; admin and archive views
// request the complete inventory. Read-only access continues to use the anon key.
const JOB_BATCH_SIZE = 250
const MAX_JOB_BATCHES = 1000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A vacancy route needs only its own row, including archived notices by direct link.
// Use the same read-only anonymous API; never consult an administrator session.
async function fetchPublicJobById(id, {signal} = {}) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return readLocalJobs().find(job => job.id === id) || null
  }
  if (!UUID_PATTERN.test(id || '')) return null
  const endpoint = new URL(`${SUPABASE_URL}/rest/v1/jobs_public`)
  endpoint.searchParams.set('select','*')
  endpoint.searchParams.set('id','eq.'+id)
  endpoint.searchParams.set('limit','1')
  const response = await fetch(endpoint.href,{headers:headers(),signal})
  if (!response.ok) throw new Error(`Failed to fetch vacancy: ${response.status}`)
  const rows = await response.json()
  if (!Array.isArray(rows) || rows.length > 1 || (rows[0] && String(rows[0].id) !== id)) throw new Error('Invalid vacancy detail response.')
  return rows.length ? mapRowToJob(rows[0]) : null
}

// Keep suggestions lightweight: bounded, anonymous public queries, with a
// same-sector recency fallback when exact matches do not fill the list.
async function fetchRelatedPublicJobs(job, {day,signal} = {}) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return rankRelatedJobs(job, readLocalJobs(), day)
  }
  if (!UUID_PATTERN.test(job?.id || '') || !['government','private'].includes(job.type) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return []
  const limit = 6
  const fields = ['organization','category','city','province']
  const filters = fields.map(field => [field, job[field]]).filter(([,value]) =>
    typeof value === 'string' && value.trim() && value.length <= 500 && !/[\u0000-\u001f\u007f]/.test(value))
  const fetchPage = async ([field,value] = []) => {
    const endpoint = new URL(`${SUPABASE_URL}/rest/v1/jobs_public`)
    endpoint.searchParams.set('select','id,title,organization,city,province,category,type,post_date,deadline,apply_link,is_archived')
    endpoint.searchParams.set('id','neq.'+job.id)
    endpoint.searchParams.set('type','eq.'+job.type)
    endpoint.searchParams.set('is_archived','eq.false')
    endpoint.searchParams.set('deadline','gte.'+day)
    endpoint.searchParams.set('post_date','lte.'+day)
    if (field) endpoint.searchParams.set(field,'eq.'+value)
    endpoint.searchParams.set('order','post_date.desc,id.asc')
    endpoint.searchParams.set('limit',String(limit))
    const response = await fetch(endpoint.href,{headers:headers(),signal})
    if (!response.ok) throw new Error(`Failed to fetch related vacancies: ${response.status}`)
    const rows = await response.json()
    if (!Array.isArray(rows) || rows.length > limit) throw new Error('Invalid related vacancy response.')
    return rows.filter(row=>UUID_PATTERN.test(row?.id || '') && row.id !== job.id &&
      row.type === job.type && row.is_archived === false && (!field || row[field] === value)).map(mapRowToJob)
  }
  const pages = await Promise.allSettled(filters.map(filter => fetchPage(filter)))
  const candidates = pages.flatMap(page => page.status === 'fulfilled' ? page.value : [])
  let ranked = rankRelatedJobs(job, candidates, day, limit)
  if (ranked.length < limit && !signal?.aborted) {
    try {
      ranked = rankRelatedJobs(job, [...candidates, ...await fetchPage()], day, limit)
    } catch (error) {
      if (!ranked.length && !pages.some(page => page.status === 'fulfilled')) throw error
    }
  }
  return ranked
}

async function fetchPublicJobs({ scope = 'all', day, includeId, signal } = {}) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return readLocalJobs()
  }
  if (scope === 'open' && !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) throw new Error('Invalid vacancy filter date.')
  const requestHeaders = scope === 'admin' ? await protectedHeaders() : headers()
  const rows = []
  const seen = new Set()
  let cursor = ''
  let complete = false
  for (let i = 0; i < MAX_JOB_BATCHES; i++) {
    const endpoint = new URL(`${SUPABASE_URL}/rest/v1/jobs_public`)
    endpoint.searchParams.set('select', '*')
    endpoint.searchParams.set('order', 'id.asc')
    endpoint.searchParams.set('limit', String(JOB_BATCH_SIZE))
    if (cursor) endpoint.searchParams.set('id', 'gt.' + cursor)
    if (scope === 'open') {
      endpoint.searchParams.set('is_archived', 'eq.false')
      endpoint.searchParams.set('deadline', 'gte.' + day)
      endpoint.searchParams.set('post_date', 'lte.' + day)
    }
    const response = await fetch(endpoint.href, { headers: requestHeaders, signal })
    if (!response.ok) throw new Error(`Failed to fetch jobs: ${response.status}`)
    const batch = await response.json()
    if (!Array.isArray(batch)) throw new Error('Invalid vacancy response.')
    if (!batch.length) {
      complete = true
      break
    }
    for (const row of batch) {
      const id = String(row?.id ?? '')
      if (!id || seen.has(id)) throw new Error('Vacancy pagination returned an invalid or repeated ID.')
      seen.add(id)
      rows.push(row)
    }
    cursor = String(batch.at(-1).id)
    // Continue even if the server has a smaller configured batch limit.
  }
  if (!complete) throw new Error('Vacancy pagination safety limit reached.')

  // Closed notices remain accessible by direct link without downloading every
  // archived record into ordinary browsing pages.
  if (scope === 'open' && UUID_PATTERN.test(includeId || '') && !seen.has(includeId)) {
    const endpoint = new URL(`${SUPABASE_URL}/rest/v1/jobs_public`)
    endpoint.searchParams.set('select', '*')
    endpoint.searchParams.set('id', 'eq.' + includeId)
    endpoint.searchParams.set('limit', '1')
    const response = await fetch(endpoint.href, { headers: requestHeaders, signal })
    if (!response.ok) throw new Error(`Failed to fetch vacancy: ${response.status}`)
    const detailRows = await response.json()
    if (!Array.isArray(detailRows) || detailRows.length > 1) throw new Error('Invalid vacancy detail response.')
    if (detailRows[0] && String(detailRows[0].id) === includeId) rows.push(detailRows[0])
  }

  return rows.map(mapRowToJob).sort((a, b) => String(b.postDate || '').localeCompare(String(a.postDate || '')) || a.id.localeCompare(b.id))
}

async function createPublicJob(jobInput, { getAccessToken, editor = false } = {}) {
  jobInput = { ...jobInput, applyLink: validateHttpUrl(jobInput.applyLink) }
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const localJob = mapInputToLocalJob(jobInput)
    const existingJobs = readLocalJobs()
    writeLocalJobs([localJob, ...existingJobs])
    return localJob
  }

  const requirements = normalizeRequirements(jobInput.requirements)
  const jobPositions = normalizeRequirements(jobInput.jobPositions || jobInput.requirements)
  const poster =
    jobInput.posterFile
      ? await uploadPosterImage(jobInput.posterFile, { preserveOriginal: jobInput.preservePosterOriginal === true, getAccessToken, editor })
      : trustedPosterReference(jobInput.posterImage || '', jobInput.posterPath || '')
  const payload = {
    title: jobInput.title,
    organization: jobInput.organization,
    location: jobInput.location || composeLocation(jobInput.city, jobInput.province || '', jobInput.country || 'In Pakistan'),
    city: jobInput.city,
    province: jobInput.province || '',
    country: jobInput.country || 'In Pakistan',
    category: jobInput.category,
    industry: jobInput.industry,
    type: jobInput.type,
    employment_type: jobInput.employmentType || '',
    source: jobInput.source || 'Website',
    post_date: jobInput.postDate,
    deadline: jobInput.deadline,
    summary: jobInput.summary,
    description: jobInput.description,
    requirements,
    job_positions: jobPositions,
    apply_procedure: jobInput.applyProcedure,
    apply_link: jobInput.applyLink,
    keywords: normalizeKeywords(jobInput.keywords),
    poster_image: poster.posterImage,
    poster_path: poster.posterPath,
    is_archived: Boolean(jobInput.isArchived),
    is_featured: Boolean(jobInput.isFeatured)
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/jobs_public`,
    {
      method: 'POST',
      headers: {
        ...(await protectedHeaders(getAccessToken)),
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    }
  )

  if (!response.ok) {
    const message = await response.text()
    if (!editor && jobInput.posterFile) await cleanupUnreferencedPoster(poster.posterPath)
    throw new Error(message || `Failed to create job: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Job creation was not confirmed.')
  return mapRowToJob(rows[0])
}

async function updatePublicJob(jobId, jobInput, { getAccessToken, editor = false } = {}) {
  jobInput = { ...jobInput, applyLink: validateHttpUrl(jobInput.applyLink) }
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existingJobs = readLocalJobs()
    const updatedJobs = existingJobs.map((job) => {
      if (job.id !== jobId) return job
      const merged = { ...job, ...mapInputToLocalJob({ ...job, ...jobInput }), id: jobId }
      return merged
    })
    writeLocalJobs(updatedJobs)
    return updatedJobs.find((job) => job.id === jobId)
  }

  const lookup = await fetch(
    `${SUPABASE_URL}/rest/v1/jobs_public?select=poster_path&id=eq.${encodeURIComponent(jobId)}&limit=1`,
    { headers: await protectedHeaders(getAccessToken) }
  )
  if (!lookup.ok) throw new Error('Unable to verify the existing job.')
  const existing = (await lookup.json())[0]
  if (!existing) throw new Error('Job no longer exists or you are not authorized.')
  const oldPosterPath = existing.poster_path || ''

  const requirements = normalizeRequirements(jobInput.requirements)
  const jobPositions = normalizeRequirements(jobInput.jobPositions || jobInput.requirements)
  const poster =
    jobInput.posterFile
      ? await uploadPosterImage(jobInput.posterFile, { preserveOriginal: jobInput.preservePosterOriginal === true, getAccessToken, editor })
      : trustedPosterReference(jobInput.posterImage || '', jobInput.posterPath || '')
  const payload = {
    title: jobInput.title,
    organization: jobInput.organization,
    location: jobInput.location || composeLocation(jobInput.city, jobInput.province || '', jobInput.country || 'In Pakistan'),
    city: jobInput.city,
    province: jobInput.province || '',
    country: jobInput.country || 'In Pakistan',
    category: jobInput.category,
    industry: jobInput.industry,
    type: jobInput.type,
    employment_type: jobInput.employmentType || '',
    source: jobInput.source || 'Website',
    post_date: jobInput.postDate,
    deadline: jobInput.deadline,
    summary: jobInput.summary,
    description: jobInput.description,
    requirements,
    job_positions: jobPositions,
    apply_procedure: jobInput.applyProcedure,
    apply_link: jobInput.applyLink,
    keywords: normalizeKeywords(jobInput.keywords),
    poster_image: poster.posterImage,
    poster_path: poster.posterPath,
    is_archived: Boolean(jobInput.isArchived),
    is_featured: Boolean(jobInput.isFeatured)
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/jobs_public?id=eq.${encodeURIComponent(jobId)}`,
    {
      method: 'PATCH',
      headers: {
        ...(await protectedHeaders(getAccessToken)),
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    }
  )

  if (!response.ok) {
    const message = await response.text()
    if (!editor && jobInput.posterFile) await cleanupUnreferencedPoster(poster.posterPath)
    throw new Error(message || `Failed to update job: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) {
    if (!editor && jobInput.posterFile) await cleanupUnreferencedPoster(poster.posterPath)
    throw new Error('Job update was not confirmed.')
  }
  if (!editor && oldPosterPath && oldPosterPath !== poster.posterPath) await cleanupUnreferencedPoster(oldPosterPath)
  return mapRowToJob(rows[0])
}

async function deletePublicJob(jobId) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existingJobs = readLocalJobs()
    writeLocalJobs(existingJobs.filter((job) => job.id !== jobId))
    return true
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/jobs_public?id=eq.${encodeURIComponent(jobId)}&select=id,poster_path`,
    {
      method: 'DELETE',
      headers: {
        ...(await protectedHeaders()),
        Prefer: 'return=representation'
      }
    }
  )
  if (!response.ok) throw new Error(`Failed to delete job: ${response.status}`)
  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Job deletion was not confirmed.')
  await cleanupUnreferencedPoster(rows[0].poster_path)
  return true
}

async function createContactMessage(contactInput) {
  contactInput = {
    fullName: String(contactInput.fullName || '').trim(),
    email: String(contactInput.email || '').trim().toLowerCase(),
    subject: String(contactInput.subject || '').trim(),
    message: String(contactInput.message || '').trim()
  }
  if (!contactInput.fullName || contactInput.fullName.length > 120 ||
      !validEmail(contactInput.email) || !contactInput.subject || contactInput.subject.length > 200 ||
      !contactInput.message || contactInput.message.length > 5000) {
    throw new Error('Enter a valid name, email, subject and message (up to 5,000 characters).')
  }
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_CONTACTS_KEY)
    const localRow = mapContactRow({
      id: `contact-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      full_name: contactInput.fullName,
      email: contactInput.email,
      subject: contactInput.subject,
      message: contactInput.message,
      is_read: false,
      reply_status: 'pending',
      created_at: new Date().toISOString(),
      updated_at: null
    })
    writeLocalCollection(LOCAL_CONTACTS_KEY, [localRow, ...existing])
    return localRow
  }

  const payload = {
    full_name: contactInput.fullName,
    email: contactInput.email,
    subject: contactInput.subject,
    message: contactInput.message
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/contact_messages`,
    {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify(payload)
    }
  )
  if (!response.ok) throw new Error('Unable to submit your message right now.')
  return true
}

function validEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function mapContactRow(row) {
  return {
    id: String(row.id),
    fullName: row.full_name,
    email: row.email,
    subject: row.subject,
    message: row.message,
    isRead: Boolean(row.is_read),
    replyStatus: row.reply_status || 'pending',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

async function fetchContactMessages() {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return readLocalCollection(LOCAL_CONTACTS_KEY)
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/contact_messages?select=*&order=created_at.desc`,
    { headers: await protectedHeaders() }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to fetch contact messages: ${response.status}`)
  }

  const rows = await response.json()
  return rows.map(mapContactRow)
}

async function updateContactMessage(messageId, patchInput) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_CONTACTS_KEY)
    const updatedRows = existing.map((row) => {
      if (row.id !== messageId) return row
      return {
        ...row,
        isRead: typeof patchInput.isRead === 'boolean' ? patchInput.isRead : row.isRead,
        replyStatus: typeof patchInput.replyStatus === 'string' ? patchInput.replyStatus : row.replyStatus,
        updatedAt: new Date().toISOString()
      }
    })
    writeLocalCollection(LOCAL_CONTACTS_KEY, updatedRows)
    return updatedRows.find((row) => row.id === messageId)
  }

  const payload = {}
  if (typeof patchInput.isRead === 'boolean') payload.is_read = patchInput.isRead
  if (typeof patchInput.replyStatus === 'string') payload.reply_status = patchInput.replyStatus
  payload.updated_at = new Date().toISOString()

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/contact_messages?id=eq.${encodeURIComponent(messageId)}`,
    {
      method: 'PATCH',
      headers: {
        ...(await protectedHeaders()),
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to update contact message: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Message update was not confirmed.')
  return mapContactRow(rows[0])
}

async function deleteContactMessage(messageId) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_CONTACTS_KEY)
    writeLocalCollection(
      LOCAL_CONTACTS_KEY,
      existing.filter((row) => row.id !== messageId)
    )
    return true
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/contact_messages?id=eq.${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      headers: {
        ...(await protectedHeaders()),
        Prefer: 'return=representation'
      }
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to delete contact message: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Message deletion was not confirmed.')
  return true
}

function mapSubscriberRow(row) {
  return {
    id: String(row.id),
    email: row.email,
    isActive: row.is_active !== false,
    source: row.source || 'website',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

async function fetchSubscribers() {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    return readLocalCollection(LOCAL_SUBSCRIBERS_KEY)
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/subscribers?select=*&order=created_at.desc`,
    { headers: await protectedHeaders() }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to fetch subscribers: ${response.status}`)
  }

  const rows = await response.json()
  return rows.map(mapSubscriberRow)
}

async function createSubscriber(subscriberInput) {
  const normalizedEmail = String(subscriberInput.email || '').trim().toLowerCase()
  if (!validEmail(normalizedEmail)) {
    throw new Error('A valid email is required.')
  }

  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_SUBSCRIBERS_KEY)
    const matched = existing.find((row) => row.email.toLowerCase() === normalizedEmail)
    if (matched) {
      const updated = {
        ...matched,
        isActive: true,
        source: subscriberInput.source || matched.source || 'website',
        updatedAt: new Date().toISOString()
      }
      const rows = existing.map((row) => (row.id === matched.id ? updated : row))
      writeLocalCollection(LOCAL_SUBSCRIBERS_KEY, rows)
      return updated
    }

    const localRow = {
      id: `subscriber-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      email: normalizedEmail,
      isActive: true,
      source: subscriberInput.source || 'website',
      createdAt: new Date().toISOString(),
      updatedAt: null
    }
    writeLocalCollection(LOCAL_SUBSCRIBERS_KEY, [localRow, ...existing])
    return localRow
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/rpc/subscribe_to_job_alerts`,
    {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({ p_email: normalizedEmail, p_source: subscriberInput.source || 'website' })
    }
  )
  if (!response.ok) throw new Error('Unable to save subscription right now.')
  return true
}

async function updateSubscriber(subscriberId, patchInput) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_SUBSCRIBERS_KEY)
    const updatedRows = existing.map((row) => {
      if (row.id !== subscriberId) return row
      return {
        ...row,
        isActive: typeof patchInput.isActive === 'boolean' ? patchInput.isActive : row.isActive,
        source: patchInput.source || row.source,
        updatedAt: new Date().toISOString()
      }
    })
    writeLocalCollection(LOCAL_SUBSCRIBERS_KEY, updatedRows)
    return updatedRows.find((row) => row.id === subscriberId)
  }

  const payload = {
    updated_at: new Date().toISOString()
  }
  if (typeof patchInput.isActive === 'boolean') payload.is_active = patchInput.isActive
  if (typeof patchInput.source === 'string') payload.source = patchInput.source

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/subscribers?id=eq.${encodeURIComponent(subscriberId)}`,
    {
      method: 'PATCH',
      headers: {
        ...(await protectedHeaders()),
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to update subscriber: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Subscriber update was not confirmed.')
  return mapSubscriberRow(rows[0])
}

async function deleteSubscriber(subscriberId) {
  if (!hasSupabaseConfig) {
    requireLocalDemo()
    const existing = readLocalCollection(LOCAL_SUBSCRIBERS_KEY)
    writeLocalCollection(
      LOCAL_SUBSCRIBERS_KEY,
      existing.filter((row) => row.id !== subscriberId)
    )
    return true
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/subscribers?id=eq.${encodeURIComponent(subscriberId)}`,
    {
      method: 'DELETE',
      headers: {
        ...(await protectedHeaders()),
        Prefer: 'return=representation'
      }
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Failed to delete subscriber: ${response.status}`)
  }

  const rows = await response.json()
  if (rows.length !== 1) throw new Error('Subscriber deletion was not confirmed.')
  return true
}

async function triggerJobAlert(job) {
  if (!hasSupabaseConfig) return false
  const accessToken = await getAdminAccessToken()
  if (!accessToken) throw new Error('Administrator session expired before the alert could be sent.')

  const response = await fetch(`${SUPABASE_URL}/functions/v1/send-job-alert`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ jobId: job.id })
  })

  if (!response.ok) {
    throw new Error('Job saved, but its email alert could not be confirmed.')
  }

  return response.json()
}

export {
  hasSupabaseConfig,
  validatePosterFile,
  trustedPosterReference,
  mapRowToJob,
  optimizePosterFile,
  fetchPublicJobs,
  fetchPublicJobById,
  fetchRelatedPublicJobs,
  createPublicJob,
  updatePublicJob,
  deletePublicJob,
  uploadPosterImage,
  deletePosterImage,
  createContactMessage,
  fetchContactMessages,
  updateContactMessage,
  deleteContactMessage,
  fetchSubscribers,
  createSubscriber,
  updateSubscriber,
  deleteSubscriber,
  triggerJobAlert
}
