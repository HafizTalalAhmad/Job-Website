import { makeHandler } from './relay.js'
const base=Deno.env.get('SUPABASE_URL')
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
async function claimQuota(): Promise<boolean> {
  if(!base||!serviceKey)throw Error('quota unavailable')
  const response=await fetch(new URL('/rest/v1/rpc/claim_pjh_analytics_quota',base),{
    method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(3000)
  })
  if(!response.ok)throw Error('quota unavailable')
  return (await response.json())===true
}
Deno.serve(makeHandler({anonKey:Deno.env.get('SUPABASE_ANON_KEY'),mode:Deno.env.get('PJH_ANALYTICS_MODE'),secret:Deno.env.get('PJH_GA_API_SECRET'),measurementId:Deno.env.get('PJH_GA_MEASUREMENT_ID'),claimQuota}))
