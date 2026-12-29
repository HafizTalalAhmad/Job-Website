import test from 'node:test'
import assert from 'node:assert/strict'
import { readConsent, writeConsent, publicCategory, analyticsEvent } from '../src/lib/analyticsPolicy.js'
test('consent is opt-in and storage failures fail closed', () => {
  const store = new Map()
  const storage = { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v) }
  assert.equal(readConsent(storage), null)
  assert.equal(writeConsent(storage, 'invalid'), false)
  assert.equal(writeConsent(storage, 'allow'), true)
  assert.equal(readConsent(storage), 'allow')
  assert.equal(writeConsent(storage, 'deny'), true)
  assert.equal(readConsent(storage), 'deny')
  assert.equal(readConsent({getItem(){throw Error()}}), null)
  assert.equal(writeConsent({setItem(){throw Error()}}, 'allow'), false)
})
test('only coarse public vacancy pages are eligible, never search or private routes', () => {
  assert.equal(publicCategory('/'), 'home')
  assert.equal(publicCategory('/jobs/government'), 'government_jobs')
  assert.equal(publicCategory('/job/abc-123'), 'job_detail')
  for (const p of ['/admin','/editor','/account-setup','/contact','/privacy','/job/user@example.com','/jobs/location/Lahore','/login','/unexpected']) assert.equal(publicCategory(p),null)
  assert.equal(publicCategory('/jobs/all','?search=private'),null)
  assert.equal(publicCategory('/job/abc','','#access_token=private'),null)
  assert.equal(publicCategory('/','','','?code=private'),null)
})
test('measurement is off unless enabled AND allowed; only fixed enums and application click on detail', () => {
  const valid = {enabled:true,consent:'allow',category:'job_detail',action:'application_click'}
  assert.deepEqual(analyticsEvent({...valid, email:'should not pass'}), {type:'pjh-analytics-v1',category:'job_detail',action:'application_click'})
  for (const altered of [{enabled:false},{enabled:undefined},{consent:null},{consent:'deny'},{category:'admin'},{category:'home'},{action:'login'}]) assert.equal(analyticsEvent({...valid,...altered}), null)
})
