import { getAdminAccessToken } from './supabaseAuth'
const base=import.meta.env.VITE_SUPABASE_URL
const publicKey=import.meta.env.VITE_SUPABASE_ANON_KEY
import { sourceIsApproved } from './collectedCandidatePolicy'
export { sourceIsApproved } from './collectedCandidatePolicy'
async function request(path,options={}){
  const token=await getAdminAccessToken()
  if(!token||!base||!publicKey)throw new Error('Administrator sign-in is required.')
  const response=await fetch(base+'/rest/v1/collected_job_candidates'+path,{...options,headers:{apikey:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation',...options.headers}})
  if(!response.ok){
    const body=await response.json().catch(()=>({}))
    throw new Error(body.code==='23505'?'This candidate already exists in the queue.':body.message||'Candidate request failed.')
  }
  return response.json()
}
export async function loadCandidates(status,offset,signal){
  if(!['pending','published','rejected'].includes(status)||!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid queue selection.')
  return request('?select=id,source_url,draft,collected_at,collection_origin,status,review_note,reviewed_at,published_job_id&status=eq.'+status+'&order=collected_at.desc,id.desc&limit=21&offset='+offset,{signal})
}
export async function saveCandidate(source,draft){
  if(!sourceIsApproved(source))throw Error('Use a specific official NJP or public service commission notice URL.')
  const rows=await request('',{method:'POST',body:JSON.stringify({source_url:source,draft})})
  if(!Array.isArray(rows)||rows.length!==1||rows[0].status!=='pending')throw Error('Candidate save was not confirmed.')
  return rows[0]
}
export async function decideCandidate(id,status,note){
  if(!/^[a-f0-9-]{36}$/i.test(id)||!['published','rejected'].includes(status)||note.trim().length<3)throw Error('A review decision and note are required.')
  const rows=await request('?id=eq.'+encodeURIComponent(id)+'&status=eq.pending',{method:'PATCH',body:JSON.stringify({status,review_note:note.trim()})})
  if(!Array.isArray(rows)||rows.length!==1||rows[0].status!==status||status==='published'&&!rows[0].published_job_id)throw Error('Decision was not confirmed; refresh the queue before retrying.')
  return rows[0]
}
