import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceIsApproved } from '../src/lib/collectedCandidatePolicy.js'
test('official detailed notice URLs accepted; homepage, spoofed host and unsafe schemes rejected',()=>{
  for(const host of ['njp.gov.pk','fpsc.gov.pk','ppsc.gop.pk','spsc.gov.pk','kppsc.gov.pk','bpsc.gob.pk'])assert.equal(sourceIsApproved('https://www.'+host+'/notice/123'),true,host)
  for(const url of ['https://njp.gov.pk/','http://njp.gov.pk/jobs/1','https://njp.gov.pk.evil.example/job','https://evil.example@njp.gov.pk/job','https://njp.gov.pk@evil.example/job','https://njp.gov.pk:8080/job','javascript:alert(1)','https://njp.gov.pk\\job','https://njp.gov.pk/job name'])assert.equal(sourceIsApproved(url),false,url)
})
