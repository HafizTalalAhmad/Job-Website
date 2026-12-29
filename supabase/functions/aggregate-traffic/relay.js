const ORIGIN='https://pakistanjobservice.com'
const CATEGORIES=new Set(['home','all_jobs','government_jobs','private_jobs','job_detail','job_directory','archives','blog','information'])
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-pjh-client','Cache-Control':'no-store','Vary':'Origin'}
const reply=(status,allowed=false)=>new Response(null,{status,headers:allowed?cors:{'Cache-Control':'no-store'}})
export function validEvent(v){
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='action,category,type'||v.type!=='pjh-aggregate-v1'||!CATEGORIES.has(v.category))return false
  return v.action==='page_view'||(v.action==='application_click'&&v.category==='job_detail')
}
export function batchPayload(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>20)throw Error('invalid batch')
  const events=rows.map(r=>{
    const start=Date.parse(r.bucket_start)
    if(!CATEGORIES.has(r.category)||!Number.isFinite(start)||!Number.isInteger(r.page_views)||!Number.isInteger(r.application_clicks)||r.page_views<0||r.application_clicks<0||r.page_views+r.application_clicks<1||r.page_views+r.application_clicks>30000)throw Error('invalid bucket')
    return {name:'pjh_aggregate_traffic',params:{public_category:r.category,pjh_page_views:r.page_views,pjh_application_clicks:r.application_clicks,aggregate_interval_utc:new Date(start).toISOString()}}
  })
  // A constant service identifier, not a visitor ID. This custom event counts totals only.
  return {client_id:'129291226.1',consent:{ad_user_data:'DENIED',ad_personalization:'DENIED'},validation_behavior:'ENFORCE_RECOMMENDATIONS',events}
}
async function readBounded(req){
  if(!req.body||Number(req.headers.get('content-length')||0)>256)throw Error('body')
  const reader=req.body.getReader();let bytes=0;let raw=''
  const decoder=new TextDecoder('utf-8',{fatal:true})
  try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>256){await reader.cancel();throw Error('body')}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
  return JSON.parse(raw)
}
export function makeHandler({anonKey,secret,measurementId,record,claim,finish,fetcher=fetch}){
  return async req=>{
    const origin=req.headers.get('origin')
    const allowed=origin===ORIGIN
    if(req.method==='OPTIONS')return reply(allowed?204:403,allowed)
    if(req.method!=='POST')return reply(405,allowed)
    if(!anonKey||req.headers.get('x-pjh-client')!==anonKey)return reply(401,allowed)
    if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply(415,allowed)
    let v;try{v=await readBounded(req)}catch{return reply(400,allowed)}
    // Cron uses the public key. It cannot supply any totals or inspect records.
    // A scheduled flush may be triggered early by any holder of the public key, but only closed batches can be claimed once.
    if(!origin&&v&&Object.keys(v).length===1&&v.type==='pjh-export-v1'){
      if(!secret||!/^G-[A-Z0-9]+$/.test(measurementId||''))return reply(503)
      let rows
      try{
        rows=await claim();if(!rows.length)return reply(204)
        const payload=batchPayload(rows)
        const url=new URL('https://www.google-analytics.com/mp/collect')
        url.searchParams.set('measurement_id',measurementId);url.searchParams.set('api_secret',secret)
        const result=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(5000)})
        await finish(rows,result.ok)
        return reply(result.ok?204:502)
      }catch{if(rows?.length)try{await finish(rows,false)}catch{};return reply(503)}
    }
    if(!allowed)return reply(403)
    if(!validEvent(v))return reply(400,true)
    try{return reply(await record(v.category,v.action)?204:429,true)}catch{return reply(503,true)}
  }
}
