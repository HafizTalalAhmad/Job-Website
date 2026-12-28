import { createPublicJob, updatePublicJob, mapRowToJob } from './jobsApi'
import { editorRequest, getEditorAccessToken, fetchCurrentEditor } from './editorAuth'

const options = { getAccessToken: getEditorAccessToken, editor: true }
export async function fetchEditorJobs({ allJobs = false } = {}) {
  if (allJobs) {
    const current = await fetchCurrentEditor()
    if (!current?.canManageAllJobs) throw new Error('Job manager access is not enabled for your account.')
    const jobs = []
    let cursor = ''
    for (let i = 0; i < 1000; i++) {
      const batch = await editorRequest('jobs_public?select=*&order=id.asc&limit=250' + (cursor ? '&id=gt.' + encodeURIComponent(cursor) : ''))
      if (!Array.isArray(batch)) throw new Error('Invalid jobs response.')
      if (!batch.length) return jobs.sort((a,b) => String(b.postDate).localeCompare(String(a.postDate)) || a.id.localeCompare(b.id))
      for (const row of batch) {
        if (!row?.id) throw new Error('Invalid job record.')
        jobs.push(mapRowToJob(row))
      }
      const next = batch.at(-1).id
      if (!next || next === cursor) throw new Error('Invalid job pagination.')
      cursor = next
    }
    throw new Error('Job list exceeded its safety limit.')
  }
  const jobs = []
  let cursor = ''
  for (let i = 0; i < 1000; i++) {
    const path = 'job_editor_posts?select=job_id,job:jobs_public(*)&order=job_id.asc&limit=250' +
      (cursor ? '&job_id=gt.' + encodeURIComponent(cursor) : '')
    const batch = await editorRequest(path)
    if (!Array.isArray(batch)) throw new Error('Invalid team jobs response.')
    if (!batch.length) return jobs.sort((a, b) => String(b.postDate).localeCompare(String(a.postDate)) || a.id.localeCompare(b.id))
    for (const row of batch) {
      if (!row.job?.id || row.job.id !== row.job_id) throw new Error('Invalid team job record.')
      jobs.push(mapRowToJob(row.job))
    }
    const next = batch.at(-1).job_id
    if (!next || next === cursor) throw new Error('Invalid job pagination.')
    cursor = next
  }
  throw new Error('Job list exceeded its safety limit.')
}
export function publishEditorJob(input, { canFeatureJobs = false } = {}) {
  return createPublicJob({ ...input, isArchived: false, isFeatured: canFeatureJobs === true && input.isFeatured === true }, options)
}
export function editEditorJob(id, input) {
  return updatePublicJob(id, input, options)
}

// Archive and restore are separate status-only actions, with no alert or poster operation.
export async function archiveEditorJob(id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid vacancy.')
  const current = await fetchCurrentEditor()
  if (current?.canArchiveJobs !== true) throw new Error('Archive access is not enabled for your account.')
  const rows = await editorRequest('jobs_public?id=eq.' + encodeURIComponent(id) + '&is_archived=eq.false', {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ is_archived: true })
  })
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== id || rows[0].is_archived !== true) throw new Error('Archive not confirmed. Refresh your jobs and try again.')
  return mapRowToJob(rows[0])
}

export async function restoreEditorJob(id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid vacancy.')
  const current = await fetchCurrentEditor()
  if (!current?.canManageAllJobs) throw new Error('Job manager access is required to restore vacancies.')
  const rows = await editorRequest('jobs_public?id=eq.' + encodeURIComponent(id) + '&is_archived=eq.true', {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ is_archived: false })
  })
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== id || rows[0].is_archived !== false) throw new Error('Restore not confirmed. Refresh your jobs and try again.')
  return mapRowToJob(rows[0])
}
