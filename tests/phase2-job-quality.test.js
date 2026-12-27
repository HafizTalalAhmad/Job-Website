import test from 'node:test'
import assert from 'node:assert/strict'
import { pakistanToday, validDate, jobStatus, publicationError, safeApplyUrl } from '../src/utils/jobQuality.js'

const job = { id: 'one', title: 'Data Analyst', organization: 'Ministry of Planning', city: 'Islamabad',
  postDate: '2026-12-18', deadline: '2027-01-01', applyLink: 'https://www.njp.gov.pk/index.php/jobs/10834' }
test('date status changes at Pakistan midnight, with inclusive deadline', () => {
  assert.equal(pakistanToday(new Date('2027-01-01T18:59:59Z')), '2027-01-01')
  assert.equal(pakistanToday(new Date('2027-01-01T19:00:00Z')), '2027-01-02')
  assert.equal(jobStatus(job, '2027-01-01'), 'open')
  assert.equal(jobStatus(job, '2027-01-02'), 'expired')
})
test('validates date ordering, future posting and impossible dates', () => {
  assert.equal(validDate('2026-02-29'), false)
  assert.equal(validDate('2028-02-29'), true)
  assert.equal(jobStatus({...job, deadline: '2026-12-01'}, '2026-12-28'), 'needs-review')
  assert.equal(jobStatus(job, '2026-12-17'), 'needs-review')
  assert.equal(jobStatus({...job, deadline: ''}, '2026-12-28'), 'needs-review')
})
test('explicitly archived jobs are not open; test listings remain unavailable', () => {
  assert.equal(jobStatus({...job, isArchived: true}, '2026-12-28'), 'archived')
  assert.equal(jobStatus({...job, title: 'ABC'}, '2026-12-28'), 'needs-review')
  assert.equal(jobStatus({...job, organization: 'Company ABC'}, '2026-12-28'), 'needs-review')
})
test('rejects unsafe and placeholder application URLs', () => {
  for (const url of ['javascript:alert(1)', 'https://example.com/jobs/1', 'https://example.invalid/apply', 'https://user:pass@www.njp.gov.pk/a', 'https://localhost/a']) assert.equal(safeApplyUrl(url), '')
  assert.equal(safeApplyUrl(job.applyLink), job.applyLink)
})
test('prevents duplicate and expired active publication, permits correcting existing and archiving', () => {
  assert.equal(publicationError(job, [job], '2026-12-28'), '')
  assert.match(publicationError({...job, id: '', title: ' Data   ANALYST '}, [job], '2026-12-28'), /already exists/)
  assert.equal(publicationError({...job, id: '', city: 'Lahore'}, [job], '2026-12-28'), '')
  assert.ok(publicationError(job, [], '2027-01-02'))
  assert.equal(publicationError({...job, isArchived: true}, [], '2027-01-02'), '')
})
