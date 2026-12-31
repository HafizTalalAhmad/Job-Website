import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'

const authSource = await readFile(new URL('../src/lib/supabaseAuth.js', import.meta.url), 'utf8')
const qualitySource = await readFile(new URL('../src/utils/jobQuality.js', import.meta.url), 'utf8')
const apiSource = await readFile(new URL('../src/lib/jobsApi.js', import.meta.url), 'utf8')
const env = { VITE_SUPABASE_URL: 'https://test.invalid', VITE_SUPABASE_ANON_KEY: 'anon-test', DEV: false }
const key = 'jobs_hub_admin_session'
const citizen = { id: 'ordinary', app_metadata: { jobs_admin: true }, user_metadata: { jobs_admin: true } }
const admin = { id: 'admin', app_metadata: {} }
const session = (user = admin, expiry = Date.now() / 1000 + 3600) => ({
  access_token: 'admin-token', refresh_token: 'refresh-token', expires_at: expiry, user
})
const contact = { fullName: 'Example User', email: 'example@example.invalid', subject: 'Test', message: 'Hello' }
const job = { title: 'Engineer', organization: 'Example', applyLink: 'https://example.invalid/apply' }
const img = { name: 'poster.jpg', type: 'image/jpeg', size: 1024 }

function storage() {
  const entries = new Map()
  return { getItem: (k) => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, String(v)), removeItem: (k) => entries.delete(k) }
}
function response(data, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' }
  })
}
async function harness({ config = env, currentSession, handle = () => response(null, 204) } = {}) {
  const calls = [], sessionStorage = storage(), localStorage = storage()
  if (currentSession) sessionStorage.setItem(key, JSON.stringify(currentSession))
  const context = vm.createContext({
    URL, Date, console, crypto: webcrypto, sessionStorage, localStorage,
    fetch: async (url, options = {}) => {
      const call = { url, method: options.method || 'GET', headers: options.headers, body: options.body }
      calls.push(call)
      return handle(call)
    }
  })
  const init = (meta) => { meta.env = config }
  const auth = new vm.SourceTextModule(authSource, { context, initializeImportMeta: init })
  const api = new vm.SourceTextModule(apiSource, { context, initializeImportMeta: init })
  const quality = new vm.SourceTextModule(qualitySource, { context })
  await api.link((specifier) => {
    if (specifier === '../utils/jobQuality') return quality
    assert.equal(specifier, './supabaseAuth')
    return auth
  })
  await api.evaluate()
  return { api: api.namespace, auth: auth.namespace, calls, sessionStorage, localStorage }
}

test('public contact submit works without admin access and returns no private row', async () => {
  const { api, calls } = await harness()
  assert.equal(await api.createContactMessage(contact), true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].headers.Authorization, 'Bearer anon-test')
  assert.equal(calls[0].headers.Prefer, 'return=minimal')
  assert.equal(JSON.parse(calls[0].body).email, contact.email)
})

test('invalid contact and subscriber input is rejected before any request', async () => {
  const { api, calls } = await harness()
  await assert.rejects(api.createContactMessage({ ...contact, message: 'x'.repeat(5001) }), /valid/)
  await assert.rejects(api.createSubscriber({ email: 'bad' }), /valid email/)
  assert.equal(calls.length, 0)
})

test('public subscription uses a write-only RPC, without reading subscriber details', async () => {
  const { api, calls } = await harness()
  assert.equal(await api.createSubscriber({ email: '  TEST@example.invalid ', source: 'contact' }), true)
  assert.match(calls[0].url, /rpc\/subscribe_to_job_alerts$/)
  assert.equal(calls[0].headers.Prefer, 'return=minimal')
  assert.deepEqual(JSON.parse(calls[0].body), { p_email: 'test@example.invalid', p_source: 'contact' })
  assert.equal(await api.createSubscriber({ email: 'footer@example.invalid', source: 'footer' }), true)
  assert.equal(JSON.parse(calls[1].body).p_source, 'footer')
})

test('production fails closed when database config is missing', async () => {
  const { api, localStorage } = await harness({ config: { DEV: false, VITE_ENABLE_LOCAL_DEMO: 'true' } })
  await assert.rejects(api.createContactMessage(contact), /not configured/)
  await assert.rejects(api.createSubscriber({ email: contact.email }), /not configured/)
  await assert.rejects(api.fetchPublicJobs(), /not configured/)
  assert.equal(localStorage.getItem('jobs_hub_local_contact_messages'), null)
})

test('demo fallback requires explicit development-only opt-in', async () => {
  const { api } = await harness({ config: { DEV: true, VITE_ENABLE_LOCAL_DEMO: 'true' } })
  const local = await api.createContactMessage(contact)
  assert.equal(local.email, contact.email)
})

test('login rejects non-members even if user or app metadata claims admin', async () => {
  const { auth, sessionStorage } = await harness({ handle: (call) => call.url.includes('/admin_users?') ? response([]) : response(session(citizen)) })
  await assert.rejects(auth.loginAdmin('test@example.invalid', 'fake-password'), /not authorized/)
  assert.equal(sessionStorage.getItem(key), null)
})

test('trusted admin session is stored, and logout revokes it locally and on server', async () => {
  const { auth, calls, sessionStorage } = await harness({
    handle: (call) => call.url.includes('/logout') ? response(null, 204) : call.url.includes('/admin_users?') ? response([{ user_id: admin.id }]) : response(session())
  })
  await auth.loginAdmin('admin@example.invalid', 'fake-password')
  assert.equal(await auth.getAdminAccessToken(), 'admin-token')
  await auth.logoutAdmin()
  assert.equal(sessionStorage.getItem(key), null)
  assert.match(calls[1].url, /admin_users/); assert.equal(calls[1].headers.Authorization, 'Bearer admin-token')
  assert.match(calls[2].url, /logout/)
})

test('expired admin sessions refresh once across concurrent requests', async () => {
  const { auth, calls } = await harness({
    currentSession: session(admin, 1),
    handle: (call) => call.url.includes('/admin_users?') ? response([{ user_id: admin.id }]) : response({ ...session(), access_token: 'refreshed-token' })
  })
  assert.deepEqual(await Promise.all([auth.getAdminAccessToken(), auth.getAdminAccessToken()]), ['refreshed-token', 'refreshed-token'])
  assert.equal(calls.length, 2)
  assert.match(calls[0].url, /refresh_token/)
  assert.match(calls[1].url, /admin_users/)
})

test('server-verified user removed from the allowlist loses the session', async () => {
  const { auth, sessionStorage } = await harness({
    currentSession: session(), handle: (call) => call.url.includes('/admin_users?') ? response([]) : response(admin)
  })
  assert.equal(await auth.fetchCurrentAdmin(), null)
  assert.equal(sessionStorage.getItem(key), null)
})

test('membership response must match the verified user; database errors fail closed', async () => {
  for (const membership of [response([{ user_id: 'different-id' }]), response({ message: 'denied' }, 403)]) {
    const { auth, sessionStorage } = await harness({
      handle: (call) => call.url.includes('/admin_users?') ? membership : response(session())
    })
    await assert.rejects(auth.loginAdmin('admin@example.invalid', 'fake-password'), /not authorized/)
    assert.equal(sessionStorage.getItem(key), null)
  }
})

test('unauthorized job delete never contacts storage or database', async () => {
  const { api, calls } = await harness()
  await assert.rejects(api.deletePublicJob('job-id'), /Admin login required/)
  assert.equal(calls.length, 0)
})

test('zero-row delete cannot report success or remove a poster', async () => {
  const { api, calls } = await harness({ currentSession: session(), handle: () => response([]) })
  await assert.rejects(api.deletePublicJob('job-id'), /not confirmed/)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].headers.Authorization, 'Bearer admin-token')
})

test('confirmed admin delete removes only an unreferenced poster afterwards', async () => {
  const { api, calls } = await harness({
    currentSession: session(),
    handle: (call) => call.url.includes('/storage/') ? response(null, 204) :
      call.method === 'DELETE' ? response([{ id: 'job-id', poster_path: 'old.jpg' }]) : response([])
  })
  assert.equal(await api.deletePublicJob('job-id'), true)
  assert.deepEqual(calls.map((c) => c.method), ['DELETE', 'GET', 'DELETE'])
  assert.ok(calls.every((c) => c.headers.Authorization === 'Bearer admin-token'))
  assert.deepEqual(JSON.parse(calls[2].body), { prefixes: ['old.jpg'] })
})

test('shared poster remains if another job still references it', async () => {
  const { api, calls } = await harness({
    currentSession: session(), handle: (call) => call.method === 'DELETE' ?
      response([{ id: 'job-id', poster_path: 'shared.jpg' }]) : response([{ id: 'other-job' }])
  })
  await api.deletePublicJob('job-id')
  assert.equal(calls.length, 2)
  assert.ok(!calls.some((c) => c.url.includes('/storage/')))
})

test('failed poster replacement leaves original poster intact', async () => {
  const { api, calls } = await harness({
    currentSession: session(),
    handle: (call) => {
      if (call.url.includes('select=poster_path')) return response([{ poster_path: 'old.jpg' }])
      if (call.method === 'PATCH') return response({ error: 'mock failure' }, 500)
      if (call.method === 'GET') return response([])
      return response(null, 204)
    }
  })
  await assert.rejects(api.updatePublicJob('job-id', { ...job, posterFile: img, posterPath: 'old.jpg' }))
  const deletion = calls.filter((c) => c.method === 'DELETE')
  assert.equal(deletion.length, 1)
  assert.notEqual(JSON.parse(deletion[0].body).prefixes[0], 'old.jpg')
  assert.ok(calls.findIndex((c) => c.method === 'PATCH') < calls.findIndex((c) => c.method === 'DELETE'))
})

test('successful poster replacement removes the old image only after confirmed PATCH', async () => {
  const { api, calls } = await harness({
    currentSession: session(),
    handle: (call) => {
      if (call.url.includes('select=poster_path')) return response([{ poster_path: 'old.jpg' }])
      if (call.method === 'PATCH') return response([{ id: 'job-id', ...JSON.parse(call.body) }])
      if (call.method === 'GET') return response([])
      return response(null, 204)
    }
  })
  const updated = await api.updatePublicJob('job-id', { ...job, posterFile: img, posterPath: 'old.jpg' })
  assert.equal(updated.id, 'job-id')
  const deletion = calls.find((c) => c.method === 'DELETE')
  assert.deepEqual(JSON.parse(deletion.body), { prefixes: ['old.jpg'] })
  assert.ok(calls.indexOf(deletion) > calls.findIndex((c) => c.method === 'PATCH'))
})

test('unsafe application URLs and disallowed/oversized posters are rejected', async () => {
  const { api, calls } = await harness({ currentSession: session() })
  await assert.rejects(api.createPublicJob({ ...job, applyLink: 'javascript:alert(1)' }), /valid HTTP/)
  assert.throws(() => api.validatePosterFile({ type: 'image/svg+xml', size: 10 }), /Choose a JPEG/)
  assert.throws(() => api.validatePosterFile({ type: 'image/png', size: 6 * 1024 * 1024 }), /Choose a JPEG/)
  assert.equal(calls.length, 0)
})

test('alert request passes only canonical job ID with administrator token', async () => {
  const { api, calls } = await harness({ currentSession: session(), handle: () => response({ accepted: 2 }) })
  const result = await api.triggerJobAlert({ id: 'job-id', title: 'untrusted', applyLink: 'untrusted' })
  assert.equal(result.accepted, 2)
  assert.deepEqual(JSON.parse(calls[0].body), { jobId: 'job-id' })
  assert.equal(calls[0].headers.Authorization, 'Bearer admin-token')
})

test('public job inventory fetch retrieves >1000 records even below requested API batch size', async () => {
  const rows = Array.from({length: 1251}, (_, i) => ({
    id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
    title: 'Vacancy ' + i, post_date: '2026-12-28'
  }))
  const { api, calls } = await harness({ handle: (call) => {
    const url = new URL(call.url)
    assert.equal(url.searchParams.get('order'), 'id.asc')
    assert.equal(url.searchParams.get('limit'), '250')
    const cursor = url.searchParams.get('id')?.replace('gt.', '') || ''
    return response(rows.filter(row => row.id > cursor).slice(0, 137))
  }})
  const jobs = await api.fetchPublicJobs()
  assert.equal(jobs.length, 1251)
  assert.equal(new Set(jobs.map(job => job.id)).size, 1251)
  assert.ok(calls.length > 5)
  assert.ok(calls.every(call => call.method === 'GET' && call.headers.Authorization === 'Bearer anon-test'))
})

test('public browsing filters archived and expired records; direct closed links fetch one record', async () => {
  const open = {id:'00000000-0000-4000-8000-000000000001',post_date:'2026-12-27',deadline:'2026-12-31',is_archived:false}
  const closed = {id:'00000000-0000-4000-8000-000000000002',post_date:'2026-12-01',deadline:'2026-12-10',is_archived:true}
  const { api, calls } = await harness({handle: call => {
    const url = new URL(call.url)
    if (url.searchParams.get('id') === 'eq.' + closed.id) return response([closed])
    assert.equal(url.searchParams.get('is_archived'), 'eq.false')
    assert.equal(url.searchParams.get('deadline'), 'gte.2026-12-28')
    assert.equal(url.searchParams.get('post_date'), 'lte.2026-12-28')
    return response(url.searchParams.has('id') ? [] : [open])
  }})
  const jobs = await api.fetchPublicJobs({scope:'open',day:'2026-12-28',includeId:closed.id})
  assert.deepEqual(Array.from(jobs,job=>job.id),[open.id,closed.id])
  assert.equal(calls.length,3)
  assert.equal(new URL(calls[2].url).searchParams.get('limit'),'1')
})

test('failed and repeated batches do not silently return incomplete inventory', async () => {
  let n = 0
  const row = {id:'same-id',post_date:'2026-12-28'}
  const repeated = await harness({handle:()=>response([row])})
  await assert.rejects(repeated.api.fetchPublicJobs(),/repeated ID/)
  const failed = await harness({handle:()=>++n===1 ? response([row]) : response({error:'failed'},500)})
  await assert.rejects(failed.api.fetchPublicJobs(),/Failed to fetch jobs/)
})

test('large static posters use smaller high-quality WebP; no savings and failures keep original', async () => {
  const { api } = await harness()
  const original = new File([new Uint8Array(800000)],'poster.jpg',{type:'image/jpeg'})
  let closed = false
  const canvas = {
    width:0,height:0,
    getContext:()=>({drawImage(){}}),
    toBlob:(callback,type,quality)=>{assert.equal(type,'image/webp');assert.equal(quality,0.92);callback(new Blob([new Uint8Array(150000)],{type}))}
  }
  const options = {decode:async()=>({width:2000,height:4000,close(){closed=true}}),makeCanvas:()=>canvas,FileType:File}
  const optimized = await api.optimizePosterFile(original, options)
  assert.equal(optimized.type,'image/webp')
  assert.equal(optimized.name,'poster.webp')
  assert.equal(optimized.size,150000)
  assert.equal(canvas.height,2800)
  assert.equal(canvas.width,1400)
  assert.ok(closed)
  canvas.toBlob = cb=>cb(new Blob([new Uint8Array(750000)],{type:'image/webp'}))
  assert.equal(await api.optimizePosterFile(original,options),original)
  assert.equal(await api.optimizePosterFile(original,{...options,decode:async()=>{throw Error('unsupported')}}),original)
  const small = new File([new Uint8Array(50000)],'small.jpg',{type:'image/jpeg'})
  assert.equal(await api.optimizePosterFile(small,options),small)
  const gif = new File([new Uint8Array(600000)],'animated.gif',{type:'image/gif'})
  assert.equal(await api.optimizePosterFile(gif,options),gif)
})

test('animated PNGs retain the source image', async () => {
  const {api}=await harness()
  const bytes = new Uint8Array(300000)
  const view = new DataView(bytes.buffer)
  view.setUint32(8,8)
  view.setUint32(12,0x6163544c) // acTL
  const original=new File([bytes],'animated.png',{type:'image/png'})
  const result=await api.optimizePosterFile(original,{decode:async()=>{throw Error('not expected')},makeCanvas:()=>({}),FileType:File})
  assert.equal(result,original)
})

test('administrator inventory requires an admin session rather than anonymous reads', async () => {
  const denied = await harness()
  await assert.rejects(denied.api.fetchPublicJobs({scope:'admin'}),/Admin login required/)
  assert.equal(denied.calls.length,0)
  const allowed = await harness({currentSession:session(),handle:()=>response([])})
  assert.equal((await allowed.api.fetchPublicJobs({scope:'admin'})).length,0)
  assert.equal(allowed.calls[0].headers.Authorization,'Bearer admin-token')
  await allowed.api.fetchPublicJobs({scope:'all'})
  assert.equal(allowed.calls[1].headers.Authorization,'Bearer anon-test')
})

test('untrusted poster references fail before creation, invalid legacy links are not rendered', async () => {
  const {api,calls}=await harness({currentSession:session()})
  await assert.rejects(api.createPublicJob({...job,posterImage:'https://foreign.invalid/poster.png'}),/Upload a poster/)
  assert.equal(calls.length,0)
  assert.equal(api.mapRowToJob({poster_image:'https://foreign.invalid/poster.png'}).posterImage,'')
  const path='posters/00000000-0000-4000-8000-000000000001.png'
  const image='https://test.invalid/storage/v1/object/public/job-posters/'+path
  assert.equal(api.mapRowToJob({poster_image:image,poster_path:path}).posterImage,image)
})

test('individual open or archived vacancy uses exactly one anonymous ID lookup',async()=>{
  const row={id:'00000000-0000-4000-8000-000000000001',title:'Selected job',is_archived:true}
  const {api,calls}=await harness({handle:()=>response([row])})
  assert.equal((await api.fetchPublicJobById(row.id)).id,row.id)
  assert.equal(calls.length,1)
  const url=new URL(calls[0].url)
  assert.equal(url.searchParams.get('id'),'eq.'+row.id)
  assert.equal(url.searchParams.get('limit'),'1')
  assert.equal(url.searchParams.has('deadline'),false)
  assert.equal(calls[0].headers.Authorization,'Bearer anon-test')
  assert.equal(await api.fetchPublicJobById('invalid,id'),null)
  assert.equal(calls.length,1)
})
test('individual missing and invalid responses fail closed',async()=>{
  const id='00000000-0000-4000-8000-000000000001'
  const missing=await harness({handle:()=>response([])})
  assert.equal(await missing.api.fetchPublicJobById(id),null)
  const wrong=await harness({handle:()=>response([{id:'wrong'}])})
  await assert.rejects(wrong.api.fetchPublicJobById(id),/Invalid vacancy detail/)
  const failed=await harness({handle:()=>response({},403)})
  await assert.rejects(failed.api.fetchPublicJobById(id),/403/)
})
test('related vacancy queries are bounded, filtered, anonymous and ranked with a same-sector fallback',async()=>{
  const current={id:'00000000-0000-4000-8000-000000000001',organization:'Agency, A & B',category:'Engineering',city:'Islamabad',province:'ICT',type:'government'}
  const make=(n, extra={})=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),title:'Vacancy '+n,organization:'Other Agency',category:'Other',city:'Lahore',province:'Punjab',type:'government',is_archived:false,post_date:'2026-12-30',deadline:'2027-01-10',apply_link:'https://agency.gov.pk/jobs',...extra})
  const employer=make(2,{organization:current.organization})
  const category=make(3,{category:current.category})
  const city=make(4,{city:current.city})
  const province=make(5,{province:current.province})
  const latest=make(6,{post_date:'2026-12-31'})
  const expired=make(7,{deadline:'2026-12-31'})
  const privateJob=make(8,{type:'private'})
  const {api,calls}=await harness({handle:call=>{
    const query=new URL(call.url).searchParams
    assert.equal(query.get('id'),'neq.'+current.id)
    assert.equal(query.get('limit'),'6')
    assert.equal(query.get('type'),'eq.government')
    assert.equal(query.get('is_archived'),'eq.false')
    assert.equal(query.get('deadline'),'gte.2027-01-01')
    assert.equal(query.get('post_date'),'lte.2027-01-01')
    assert.ok(!query.get('select').includes('description'))
    if(query.has('organization')) return response([employer])
    if(query.has('category')) return response([category])
    if(query.has('city')) return response([city])
    if(query.has('province')) return response([province])
    return response([latest,employer,expired,privateJob,make(9)])
  }})
  const rows=await api.fetchRelatedPublicJobs(current,{day:'2027-01-01'})
  assert.equal(calls.length,5)
  assert.deepEqual(Array.from(rows,r=>r.id),[employer.id,category.id,city.id,province.id,latest.id,make(9).id])
  assert.ok(calls.every(call=>call.headers.Authorization==='Bearer anon-test'))
})
test('failed exact queries still allow same-sector fallback on private detail pages',async()=>{
  const current={id:'00000000-0000-4000-8000-000000000001',organization:'Employer',category:'Engineering',type:'private'}
  const other={id:'00000000-0000-4000-8000-000000000002',title:'Engineer',organization:'Another Employer',type:'private',is_archived:false,post_date:'2026-12-30',deadline:'2027-01-10',apply_link:'https://company.com/jobs'}
  const {api}=await harness({handle:call=>{
    const query=new URL(call.url).searchParams
    return query.has('organization') || query.has('category') ? response({},503) : response([other])
  }})
  const rows=await api.fetchRelatedPublicJobs(current,{day:'2027-01-01'})
  assert.deepEqual(Array.from(rows,r=>r.id),[other.id])
})
test('related lookup errors remain separate from successful detail retrieval',async()=>{
  const current={id:'00000000-0000-4000-8000-000000000001',organization:'Agency',category:'Engineering',type:'government'}
  const {api}=await harness({handle:call=>new URL(call.url).searchParams.get('id')==='eq.'+current.id?response([current]):response({},503)})
  const selected=await api.fetchPublicJobById(current.id)
  assert.equal(selected.id,current.id)
  await assert.rejects(api.fetchRelatedPublicJobs(selected,{day:'2027-01-01'}),/503/)
})
