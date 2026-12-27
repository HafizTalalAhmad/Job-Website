import { corsHeaders, json, serviceClient, requireJobsAdmin, validCronSecret } from '../_shared/security.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    // A scheduled invocation must supply a separately provisioned cron secret.
    if (!validCronSecret(request) && !(await requireJobsAdmin(request))) {
      return json({ error: 'Administrator or scheduler authorization required' }, 403)
    }
    const supabase = serviceClient()
    const cutoffDate = new Date()
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 30)
    const cutoff = cutoffDate.toISOString().slice(0, 10)

    // Apply the date/archive predicates on the UPDATE itself to avoid races,
    // and count changed rows without returning job records to callers.
    const { count, error } = await supabase.from('jobs_public')
      .update({ is_archived: true }, { count: 'exact' })
      .eq('is_archived', false).lte('deadline', cutoff)
    if (error) throw error
    return json({ archived: count ?? 0, cutoff })
  } catch {
    return json({ error: 'Archive operation could not be completed' }, 500)
  }
})
