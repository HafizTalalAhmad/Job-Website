import test from 'node:test'
import assert from 'node:assert/strict'
import {safeEvent,measurementPayload,makeHandler,ORIGIN} from '../supabase/functions/consent-analytics/relay.js'
const ok={type:'pjh-analytics-v1',category:'job_detail',action:'application_click'}
const conf={anonKey:'public-test',mode:'validate',secret:'synthetic-secret',measurementId:'G-TEST123'}
function request(data=ok,headers={},method='POST'){return new Request('https://test.invalid',{method,headers:{origin:ORIGIN,authorization:'Bearer public-test',apikey:'public-test','x-pjh-client':'public-test','content-type':'application/json',...headers},body:method==='POST'?JSON.stringify(data):undefined})}
test('strict event allowlist; no extraneous identifiers',()=>{
 assert.deepEqual(safeEvent(ok),{action:'application_click',category:'job_detail'})
 for(const event of [{...ok,email:'x@example.com'},{...ok,category:'admin'},{...ok,category:'home'},{...ok,action:'login'},{...ok,type:'x'}])assert.equal(safeEvent(event),null)
 const payload=measurementPayload(safeEvent(ok),a=>{a.set([12,34]);return a})
 assert.equal(payload.client_id,'12.34');assert.equal(payload.consent.ad_user_data,'DENIED');assert.equal(payload.consent.ad_personalization,'DENIED')
 assert.equal(payload.events[0].params.page_location,ORIGIN+'/vacancies/job-detail/')
 assert.ok(!JSON.stringify(payload).includes('x@example.com'))
})
test('relay rejects credentials, disallowed routes, unknown fields and disabled mode without contacting Google',async()=>{
 let calls=0,quotas=0;const handler=makeHandler({...conf,claimQuota:async()=>{quotas++;return true},fetcher:async()=>{calls++;return new Response(null,{status:204})}})
 assert.equal((await handler(request(ok,{origin:'https://other.invalid'}))).status,403)
 assert.equal((await handler(request(ok,{'x-pjh-client':'wrong-key'}))).status,401)
 assert.equal((await handler(request({...ok,category:'admin'}))).status,400)
 assert.equal((await handler(request({...ok,secret:'x'.repeat(600)}))).status,400)
 assert.equal((await handler(request(ok,{},'OPTIONS'))).status,204)
 assert.equal((await makeHandler({...conf,mode:'disabled',claimQuota:async()=>{throw Error()}})(request())).status,503)
 assert.equal(calls,0);assert.equal(quotas,0)
})
test('atomic quota failure blocks Google; validation endpoint rejects errors',async()=>{
 let sent=0;const no=makeHandler({...conf,claimQuota:async()=>false,fetcher:async()=>{sent++}})
 assert.equal((await no(request())).status,429);assert.equal(sent,0)
 const relay=makeHandler({...conf,claimQuota:async()=>true,fetcher:async(url,opts)=>{sent++;assert.equal(url.pathname,'/debug/mp/collect');assert.equal(url.searchParams.get('api_secret'),'synthetic-secret');assert.equal(JSON.parse(opts.body).events[0].name,'application_click');assert.deepEqual(Object.keys(opts.headers),['Content-Type']);return Response.json({validationMessages:[]})}})
 assert.equal((await relay(request())).status,204);assert.equal(sent,1)
 const bad=makeHandler({...conf,claimQuota:async()=>true,fetcher:async()=>Response.json({validationMessages:[{description:'invalid'}]})})
 assert.equal((await bad(request())).status,502)
})
test('collect mode submits only one sanitized event; no retry or redirect',async()=>{
 const handler=makeHandler({...conf,mode:'collect',claimQuota:async()=>true,fetcher:async(url,opt)=>{assert.equal(url.pathname,'/mp/collect');assert.equal(opt.redirect,'error');const body=JSON.parse(opt.body);assert.equal(body.events.length,1);assert.ok(!('ip_override' in body));assert.ok(!('user_id' in body));return new Response(null,{status:204})}})
 assert.equal((await handler(request())).status,204)
})

test('gateway-normalized headers do not affect public client check; validation cannot collect',async()=>{
 const handler=makeHandler({...conf,claimQuota:async()=>true,fetcher:async()=>Response.json({validationMessages:[]})})
 assert.equal((await handler(request(ok,{authorization:'Bearer gateway-normalized',apikey:'gateway-normalized'}))).status,204)
 assert.equal((await handler(request(ok,{'x-pjh-client':''}))).status,401)
 let calls=0
 const collect=makeHandler({...conf,mode:'collect',claimQuota:async()=>true,fetcher:async()=>{calls++;return new Response(null,{status:204})}})
 assert.equal((await collect(request(ok,{'x-pjh-validation-only':'1'}))).status,409)
 assert.equal((await collect(request(ok,{'x-pjh-synthetic-test':'1'}))).status,409)
 assert.equal(calls,0)
})
test('verification mode blocks visitor events and allows only named synthetic event',async()=>{
 let calls=0
 const handler=makeHandler({...conf,mode:'verify',claimQuota:async()=>true,fetcher:async(url,opts)=>{calls++;assert.equal(url.pathname,'/mp/collect');const payload=JSON.parse(opts.body);assert.equal(payload.events[0].name,'pjh_activation_test');assert.equal(payload.events[0].params.debug_mode,true);return new Response(null,{status:204})}})
 assert.equal((await handler(request())).status,503)
 assert.equal((await handler(request(ok,{'x-pjh-synthetic-test':'1'}))).status,400)
 assert.equal((await handler(request({type:'pjh-analytics-v1',category:'home',action:'page_view'},{'x-pjh-synthetic-test':'1'}))).status,204)
 assert.equal(calls,1)
})
