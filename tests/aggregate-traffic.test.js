import test from 'node:test'
import assert from 'node:assert/strict'
import {categoryFor,aggregateEvent} from '../public/pjh-aggregate.js'
import {batchPayload,validEvent,makeHandler} from '../supabase/functions/aggregate-traffic/relay.js'
test('counts public routes including campaign links and SEO pages, excludes private and auth routes',()=>{
  assert.equal(categoryFor('/','','?utm_source=chatgpt.com'),'home')
  assert.equal(categoryFor('/','#/jobs/organization'),'job_directory')
  assert.equal(categoryFor('/vacancies/123/'),'job_detail')
  for(const hash of ['#/admin','#/editor','#/account-setup','#access_token=secret','#/unknown'])assert.equal(categoryFor('/',hash),null)
  assert.equal(categoryFor('/','','?code=secret'),null)
  assert.deepEqual(aggregateEvent(categoryFor('/','#/job/123?search=private'),'page_view'),{type:'pjh-aggregate-v1',category:'job_detail',action:'page_view'})
})
test('strict shape, aggregate totals not user events or individual identifiers',()=>{
  const item={type:'pjh-aggregate-v1',category:'home',action:'page_view'}
  assert.equal(validEvent(item),true)
  for(const v of [{...item,url:'x'},{...item,category:'admin'},{...item,action:'application_click'},{...item,type:'pjh-export-v1'}])assert.equal(validEvent(v),false)
  const payload=batchPayload([{bucket_start:'2026-12-29T10:00:00Z',category:'home',page_views:7,application_clicks:0,visitor:'secret'}])
  assert.equal(payload.events[0].name,'pjh_aggregate_traffic')
  assert.equal(payload.events[0].params.pjh_page_views,7)
  assert.equal(payload.consent.ad_personalization,'DENIED')
  assert.doesNotMatch(JSON.stringify(payload),/secret|page_location|user_id|referrer|job_id/)
  assert.throws(()=>batchPayload([{bucket_start:'bad',category:'home',page_views:2,application_clicks:0}]))
})
test('record endpoint never sends individual events to Google; export accepts only server totals',async()=>{
  const calls=[];let finished=false
  const rows=[{bucket_start:'2026-12-29T10:00:00Z',category:'home',page_views:11,application_clicks:0}]
  const handler=makeHandler({anonKey:'test',secret:'not-real',measurementId:'G-TEST',record:async(c,a)=>{calls.push([c,a]);return true},claim:async()=>rows,finish:async(r,s)=>{finished=s},fetcher:async(u,o)=>{calls.push(JSON.parse(o.body));return {ok:true}}})
  const req=(body,origin='https://pakistanjobservice.com')=>new Request('https://example.test',{method:'POST',headers:{'content-type':'application/json','x-pjh-client':'test',...(origin?{origin}:{})},body:JSON.stringify(body)})
  assert.equal((await handler(req({type:'pjh-aggregate-v1',category:'home',action:'page_view'}))).status,204)
  assert.deepEqual(calls,[['home','page_view']])
  assert.equal((await handler(req({type:'pjh-export-v1',count:999},null))).status,403)
  assert.equal((await handler(req({type:'pjh-export-v1'},null))).status,204)
  assert.equal(calls[1].events[0].params.pjh_page_views,11);assert.equal(finished,true)
})
