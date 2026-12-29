import { makeHandler } from './relay.js'
const base=Deno.env.get('SUPABASE_URL')
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
async function rpc(name:string,body:unknown) {
  if(!base||!serviceKey)throw Error('unavailable')
  const response=await fetch(new URL('/rest/v1/rpc/'+name,base),{
    method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(4000)
  })
  if(!response.ok)throw Error('unavailable')
  if(response.status===204)return null
  return await response.json()
}
Deno.serve(makeHandler({
  // Match the site's deployed public legacy JWT (gateway JWT verification remains enabled).
  anonKey:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqcnRmcGx6YnJtZm5vcHN1Y3lnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NjE1NDksImV4cCI6MjA4OTAzNzU0OX0.y0Xi6LEFoBvJyDvF68NCIFphdOtQ8VU5kCA4TSRKlYA",
  secret:Deno.env.get('PJH_GA_API_SECRET'),
  measurementId:Deno.env.get('PJH_GA_MEASUREMENT_ID'),
  record:(category:string,action:string)=>rpc('record_pjh_aggregate',{p_category:category,p_action:action}),
  claim:()=>rpc('claim_pjh_aggregate_batch',{}),
  finish:(rows:{bucket_start:string,category:string}[],sent:boolean)=>rpc('finish_pjh_aggregate_batch',{p_rows:rows.map(({bucket_start,category})=>({bucket_start,category})),p_sent:sent})
}))
