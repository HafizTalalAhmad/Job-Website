import { sourceIsApproved } from '../lib/collectedCandidatePolicy.js'

// Collected official notices have a distinct role title and explanatory summary.
// Preserve the existing editorial headlines for manually authored listings.
export function jobHeadline(job) {
  const title = String(job.title || '').trim()
  const summary = String(job.summary || '').trim()
  return job.type === 'government' && sourceIsApproved(job.source) ? title || summary : summary || title
}
