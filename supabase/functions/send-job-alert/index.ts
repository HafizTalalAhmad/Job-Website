import { corsHeaders, json, serviceClient, requireJobsAdmin, safeHttpUrl } from '../_shared/security.ts'

// Outbound email delivery is intentionally paused until the website owner
// authorizes the external processor and the privacy/deployment review is
// complete. This endpoint never reads subscriber emails or calls a provider.
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    if (!(await requireJobsAdmin(request))) return json({ error: 'Administrator authorization required' }, 403)
    const input = await request.json().catch(() => null)
    const jobId = typeof input?.jobId === 'string' ? input.jobId.trim() : ''
    if (!jobId || jobId.length > 128) return json({ error: 'Valid job ID required' }, 400)

    // Load only the canonical job, not arbitrary caller-provided content.
    const db = serviceClient()
    const { data: job, error } = await db.from('jobs_public')
      .select('id,deadline,apply_link,is_archived').eq('id', jobId).maybeSingle()
    if (error) throw error
    if (!job || job.is_archived || !job.deadline || job.deadline < new Date().toISOString().slice(0, 10)) {
      return json({ error: 'Active, unexpired job required' }, 400)
    }
    safeHttpUrl(job.apply_link)

    // Store the job ID only for operator review; no automatic retry worker or
    // outbound action is scheduled. The unique key prevents duplicate claims.
    const { error: claimError } = await db.from('job_alert_dispatches')
      .insert({ job_id: String(job.id), state: 'awaiting_approval' })
    if (claimError?.code === '23505') return json({ delivery: 'paused', alreadyRecorded: true }, 202)
    if (claimError) throw claimError
    return json({ delivery: 'paused', recorded: true }, 202)
  } catch {
    return json({ error: 'Alert could not be recorded for review' }, 502)
  }
})
