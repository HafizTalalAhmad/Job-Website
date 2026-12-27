import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-jobs-cron-secret'
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  })
}

export function serviceClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Backend not configured')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

// Verify the token via Auth rather than trusting client-provided claims or roles.
export async function requireJobsAdmin(request: Request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_ANON_KEY')
  if (!token || !url || !key) return false
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  })
  const { data, error } = await auth.auth.getUser(token)
  if (error || !data.user?.id) return false
  // This request carries the caller's verified JWT, so the existing
  // self-read allowlist policy applies. No service role or user-editable
  // metadata is used to decide whether this caller is an administrator.
  const { data: member, error: membershipError } = await auth.from('admin_users')
    .select('user_id').eq('user_id', data.user.id).maybeSingle()
  return !membershipError && member?.user_id === data.user.id
}

export function validCronSecret(request: Request) {
  const expected = Deno.env.get('JOBS_CRON_SECRET')
  const actual = request.headers.get('x-jobs-cron-secret')
  if (!expected || !actual || expected.length < 32 || expected.length !== actual.length) return false
  // Compare the full value, not early-exiting on a byte mismatch.
  let difference = 0
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ actual.charCodeAt(i)
  return difference === 0
}

export function safeHttpUrl(value: unknown) {
  const url = new URL(String(value || ''))
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Invalid application URL')
  }
  return url.href
}
