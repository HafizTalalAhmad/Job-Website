export const ORIGIN = 'https://pakistanjobservice.com'
const CATEGORIES = new Set(['home','all_jobs','government_jobs','private_jobs','job_detail'])
const LABELS = {home:'Home',all_jobs:'All jobs',government_jobs:'Government jobs',private_jobs:'Private jobs',job_detail:'Job details'}
const PATHS = {home:'/',all_jobs:'/vacancies/',government_jobs:'/vacancies/government/',private_jobs:'/vacancies/private/',job_detail:'/vacancies/job-detail/'}
const headers = {'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-pjh-client, x-pjh-validation-only, x-pjh-synthetic-test','Cache-Control':'no-store','Vary':'Origin'}
const response = (status, allowed = true) => new Response(null,{status,headers:allowed?headers:{'Cache-Control':'no-store'}})
export function safeEvent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'action,category,type') return null
  if(value.type!=='pjh-analytics-v1'||!CATEGORIES.has(value.category))return null
  if(value.action!=='page_view' && !(value.action==='application_click'&&value.category==='job_detail'))return null
  return {action:value.action,category:value.category}
}
export function measurementPayload(event, random=crypto.getRandomValues.bind(crypto)) {
  // Per-event random identifier only. Never derive it from a visitor, browser, IP or account.
  const id = Array.from(random(new Uint32Array(2))).join('.')
  return {client_id:id,consent:{ad_user_data:'DENIED',ad_personalization:'DENIED'},validation_behavior:'ENFORCE_RECOMMENDATIONS',
    events:[{name:event.action,params:{page_location:ORIGIN+PATHS[event.category],page_title:LABELS[event.category],public_category:event.category}}]}
}
async function readBounded(req) {
  if (!req.body || Number(req.headers.get('content-length')||0)>512) throw Error('body')
  const reader=req.body.getReader()
  let total=0;const chunks=[]
  try {for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>512){await reader.cancel();throw Error('body')}chunks.push(value)}}
  finally {reader.releaseLock()}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
}
export function makeHandler({anonKey,mode,secret,measurementId,claimQuota,fetcher=fetch}) {
  return async req=>{
    if(req.headers.get('origin')!==ORIGIN)return response(403,false)
    if(req.method==='OPTIONS')return response(204)
    if(req.method!=='POST')return response(405)
    // The Supabase gateway verifies JWTs. It may normalize Authorization/apikey before forwarding.
    // This additional dedicated header is a public client identifier, not a private credential.
    if(!anonKey||req.headers.get('x-pjh-client')!==anonKey)return response(401)
    const validationOnly=req.headers.get('x-pjh-validation-only')==='1'
    const synthetic=req.headers.get('x-pjh-synthetic-test')==='1'
    if(validationOnly&&mode!=='validate')return response(409)
    if(synthetic&&mode!=='verify')return response(409)
    if(mode==='verify'&&!synthetic)return response(503)
    if(!['validate','verify','collect'].includes(mode)||!secret||!/^G-[A-Z0-9]+$/.test(measurementId||''))return response(503)
    if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return response(415)
    let event
    try {event=safeEvent(await readBounded(req))}catch{return response(400)}
    if(!event)return response(400)
    if(synthetic&&(event.action!=='page_view'||event.category!=='home'))return response(400)
    try {
      if(!(await claimQuota()))return response(429)
      const url=new URL(mode==='validate'?'https://www.google-analytics.com/debug/mp/collect':'https://www.google-analytics.com/mp/collect')
      url.searchParams.set('measurement_id',measurementId);url.searchParams.set('api_secret',secret)
      const payload=measurementPayload(event)
      if(synthetic){payload.events=[{name:'pjh_activation_test',params:{session_id:Math.floor(Date.now()/1000),engagement_time_msec:1,debug_mode:true}}]}
      const result=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(5000)})
      if(!result.ok)return response(502)
      if(mode==='validate'){
        const parsed=await result.json()
        if(!Array.isArray(parsed.validationMessages)||parsed.validationMessages.length)return response(502)
      }
      return response(204)
    }catch{return response(503)} // Never log secret URLs, request data or visitor identifiers.
  }
}
