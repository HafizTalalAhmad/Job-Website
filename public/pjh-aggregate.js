// Cookieless aggregate counters. No visitor identifier, cookies, storage, full URL, search terms or referrer.
const endpoint='https://cjrtfplzbrmfnopsucyg.supabase.co/functions/v1/aggregate-traffic'
const publicKey='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqcnRmcGx6YnJtZm5vcHN1Y3lnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NjE1NDksImV4cCI6MjA4OTAzNzU0OX0.y0Xi6LEFoBvJyDvF68NCIFphdOtQ8VU5kCA4TSRKlYA'
export function categoryFor(pathname,hash='',outerSearch=''){
  // Auth tokens (including outer auth query) must never be observed as public routes.
  if(/(?:^|[?&])(?:code|token|access_token|refresh_token|error|token_hash|type)=/i.test(outerSearch))return null
  if(pathname==='/'||pathname==='/index.html'){
    if(hash&&!hash.startsWith('#/'))return null
    const route=(hash?hash.slice(1):'/').split(/[?#]/,1)[0]
    if(route==='/')return 'home'
    if(route==='/jobs/government')return 'government_jobs'
    if(route==='/jobs/private')return 'private_jobs'
    if(route==='/jobs/all')return 'all_jobs'
    if(/^\/job\/[a-z0-9-]{1,80}$/i.test(route))return 'job_detail'
    if(/^\/jobs\/(date|location|profession|industry|organization|departments|newspaper)(?:\/[^/]+)?$/.test(route))return 'job_directory'
    if(route==='/archives')return 'archives'
    if(/^\/blog(?:\/[^/]+)?$/.test(route))return 'blog'
    if(['/about','/terms','/privacy','/contact'].includes(route))return 'information'
    return null
  }
  if(hash&&/^#(?:access_token|refresh_token|error|code|token)/i.test(hash))return null
  if(pathname==='/vacancies/')return 'all_jobs'
  if(pathname==='/vacancies/government/')return 'government_jobs'
  if(pathname==='/vacancies/private/')return 'private_jobs'
  if(/^\/vacancies\/[a-z0-9-]{1,80}\/$/i.test(pathname))return 'job_detail'
  return null
}
export function aggregateEvent(category,action){
  if(!category||!['page_view','application_click'].includes(action)||action==='application_click'&&category!=='job_detail')return null
  return {type:'pjh-aggregate-v1',category,action}
}
if(typeof window!=='undefined'&&window.location.origin==='https://pakistanjobservice.com'){
  let last=null
  const category=()=>categoryFor(location.pathname,location.hash,location.search)
  const emit=(action)=>{
    const body=aggregateEvent(category(),action);if(!body||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true)return
    fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:publicKey,Authorization:'Bearer '+publicKey,'x-pjh-client':publicKey},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true,body:JSON.stringify(body)}).catch(()=>{})
  }
  const view=()=>{
    const key=location.pathname+'|'+location.hash.split(/[?]/,1)[0]
    if(key===last)return
    last=key;emit('page_view')
  }
  window.addEventListener('hashchange',view);window.addEventListener('pageshow',e=>{if(e.persisted){last=null;view()}})
  document.addEventListener('click',e=>{if(e.isTrusted&&e.target instanceof Element&&e.target.closest('a[data-pjh-application]'))emit('application_click')},true)
  view()
}
