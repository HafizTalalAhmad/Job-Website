import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDate } from '../utils/jobs'
import Breadcrumbs from '../components/Breadcrumbs'
import { useJobs } from '../context/JobsContext'
import { jobStatus, safeApplyUrl, statusLabels } from '../utils/jobQuality'

function JobDetailPage() {
  const { allJobs, jobs, today, isLoadingJobs, jobsError } = useJobs()
  const { id } = useParams()
  const job = allJobs.find((item) => item.id === id)

  if (isLoadingJobs || jobsError || !job || jobStatus(job, today) === 'needs-review') {
    return (
      <main className="container page-block">
        <h1>{isLoadingJobs ? 'Loading vacancy…' : jobsError ? 'Unable to load vacancy' : 'Vacancy unavailable'}</h1>
        <p>{isLoadingJobs ? 'Please wait.' : 'This vacancy is not currently available.'}</p>
        <Link to="/" className="action-btn secondary">Back to Home</Link>
      </main>
    )
  }

  const status = jobStatus(job, today)
  const canApply = status === 'open'
  const applyUrl = canApply ? safeApplyUrl(job.applyLink) : ''
  const isPrivateJob = job.type === 'private'
  const parentTo = isPrivateJob ? '/jobs/private' : '/jobs/government'
  const parentLabel = isPrivateJob ? 'Private Jobs' : 'Government Jobs'
  const heroLabel = isPrivateJob ? 'Private Sector Opportunity' : 'Government Opportunity'
  const factsTitle = isPrivateJob ? 'Private Job Snapshot' : 'Job Facts'
  const applyButtonLabel = isPrivateJob ? 'Open Company Apply Link' : 'Apply Now'
  const backButtonLabel = isPrivateJob ? 'Back to Private Jobs' : 'Back to Government Jobs'
  const posterTitle = isPrivateJob ? 'Private Job Poster' : 'Job Poster'
  const bottomApplyCopy = isPrivateJob
    ? `Please visit the company link below to apply for ${job.organization} ${job.title}:`
    : `Please visit the link given below to Apply Online for ${job.organization} ${job.title}:`
  const relatedJobs = jobs
    .filter(
      (item) =>
        item.id !== job.id &&
        item.type === job.type &&
        (item.category === job.category || item.organization === job.organization)
    )
    .slice(0, 4)
  const otherPrivateJobs = jobs
    .filter((item) => item.id !== job.id && item.type === 'private' && item.organization === job.organization)
    .slice(0, 4)
  const provinceText = job.province || (job.location ? String(job.location).split(',')[0].trim() : '-')
  const countryText = job.country || 'In Pakistan'
  const posterImage = job.posterImage || ''
  const currentPageUrl = typeof window !== 'undefined' ? window.location.href : ''
  const shareText = `${job.title} - ${job.organization}`
  const facebookShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(currentPageUrl)}`
  const xShare = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(currentPageUrl)}`
  const emailShare = `mailto:?subject=${encodeURIComponent(shareText)}&body=${encodeURIComponent(currentPageUrl)}`
  const keywordItems = [
    job.title,
    job.source,
    `${job.organization}`,
    `${job.industry} Sector`,
    `${job.type} jobs in ${job.city}`,
    `${job.category} Criteria / Educational - Requirements`,
    `How to Apply, Application Deadline / Procedure, Last Date to Apply`
  ]
  const displayKeywords = job.keywords && job.keywords.length ? job.keywords : keywordItems
  const privateHeaderMeta = [
    job.organization,
    `${job.city}, ${provinceText}`,
    job.category,
    job.employmentType || 'Private Job'
  ]
  const privateRoleOverview = job.summary && job.summary !== job.description ? job.summary : job.description
  const privateTags = Array.from(
    new Set([job.category, job.industry, job.source, job.city, provinceText].filter(Boolean).concat(job.keywords || []))
  ).slice(0, 8)
  const companyMonogram = (job.organization || 'PJ')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <main className="container page-block">
      <Breadcrumbs jobTitle={job.title} parentTo={parentTo} parentLabel={parentLabel} />
      {!canApply && <section className="panel" role="status"><strong>{statusLabels[status]}</strong><p>This notice is retained for reference only. <Link to="/jobs/all">Browse open vacancies</Link>.</p></section>}

      {isPrivateJob ? (
        <article className="job-detail job-detail-private">
          <div className="private-detail-shell">
            <div className="private-detail-main">
              <section className="private-company-hero">
                <div className="private-company-head">
                  <div className="private-company-mark" aria-label={`${job.organization} logo`}>
                    {companyMonogram}
                  </div>
                  <div className="private-company-copy">
                    <h1>{job.title}</h1>
                    <p className="private-company-name">{job.organization}</p>
                    <p className="private-job-summary">{privateRoleOverview}</p>
                    <p className="private-job-meta-line">{privateHeaderMeta.join(' | ')}</p>
                  </div>
                </div>
              </section>

              <section className="private-detail-section private-detail-section-lead">
                <h2>Job Details</h2>
                <p>{job.description}</p>
                <h3 className="private-detail-subhead">Key Responsibilities</h3>
                <ul>
                  {(job.jobPositions || job.requirements || []).map((req) => (
                    <li key={req}>{req}</li>
                  ))}
                </ul>
                <h3 className="private-detail-subhead">Application Process</h3>
                <p>{job.applyProcedure}</p>
                {canApply && <><h3 className="private-detail-subhead">Ready to Apply?</h3>
                <p>
                  If this role aligns with your goals, open the company application link and complete your submission
                  before the deadline.
                </p></>}
              </section>
            </div>

            <aside className="private-detail-side">
              <div className="detail-card detail-card-private private-apply-card">
                <div className="private-sidebar-row">
                  <strong>Advertisement published</strong>
                  <span>{formatDate(job.postDate)}</span>
                </div>
                <div className="private-sidebar-row">
                  <strong>Application deadline</strong>
                  <span>{formatDate(job.deadline)}</span>
                </div>

                <div className="detail-actions private-detail-actions">
                  {canApply && <a href={applyUrl} data-pjh-application="true" target="_blank" rel="noreferrer" className="action-btn private-apply-main-btn">{applyButtonLabel}</a>}
                  <div className="private-side-actions">
                    <button
                      type="button"
                      className="private-side-action-btn"
                      onClick={() => navigator.clipboard?.writeText(currentPageUrl)}
                    >
                      Save Link
                    </button>
                    <a href={xShare} target="_blank" rel="noreferrer" className="private-side-action-btn">
                      Share
                    </a>
                  </div>
                </div>
              </div>

              <div className="detail-card detail-card-private private-sidebar-card">
                <h3>Location</h3>
                <p>{job.city}, {provinceText}</p>
              </div>

              <div className="detail-card detail-card-private private-sidebar-card">
                <h3>Type of work</h3>
                <div className="private-side-pill-row">
                  <span className="private-side-pill">{job.employmentType || 'Private Job'}</span>
                </div>
              </div>

              <div className="detail-card detail-card-private private-sidebar-card">
                <h3>Professions</h3>
                <div className="private-side-pill-row">
                  <span className="private-side-pill">{job.category}</span>
                </div>
              </div>

              <div className="detail-card detail-card-private private-sidebar-card">
                <h3>Job Tags</h3>
                <div className="private-side-pill-row">
                  {privateTags.map((item) => (
                    <span key={item} className="private-side-pill">{item}</span>
                  ))}
                </div>
              </div>
            </aside>
          </div>

          {otherPrivateJobs.length > 0 && (
            <section className="private-related-block">
              <h2 className="private-related-title">Other jobs ({otherPrivateJobs.length})</h2>
              <div className="private-related-grid">
                {otherPrivateJobs.map((item) => (
                  <Link key={item.id} to={`/job/${item.id}`} className="private-related-card">
                    <span className="private-related-age">{formatDate(item.postDate)}</span>
                    <div className="private-related-mark">
                      {(item.organization || 'PJ')
                        .split(' ')
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join('')
                        .toUpperCase()}
                    </div>
                    <strong>{item.title}</strong>
                    <span>{item.organization}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="private-related-block">
            <h2 className="private-related-title">Similar jobs ({relatedJobs.length})</h2>
            <div className="private-related-grid">
              {relatedJobs.map((item) => (
                <Link key={item.id} to={`/job/${item.id}`} className="private-related-card">
                  <span className="private-related-age">{formatDate(item.postDate)}</span>
                  <div className="private-related-mark">
                    {(item.organization || 'PJ')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                  <strong>{item.title}</strong>
                  <span>{item.organization}</span>
                </Link>
              ))}
            </div>
          </section>
        </article>
      ) : (
        <article className="job-detail">
          <div className="section-kicker">{heroLabel}</div>
          <h1>{job.title}</h1>
          <p className="detail-meta">
            {job.organization} | {job.city} | {provinceText} | {countryText} | {job.type} | {job.industry}
          </p>

          <div className="detail-grid">
            <div>
              <h2>Job Description</h2>
              <p>{job.description}</p>

              <h2>Job Positions</h2>
              <ul>
                {(job.jobPositions || job.requirements || []).map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>

              <h2>Application Procedure</h2>
              <p>{job.applyProcedure}</p>
            </div>

            <aside className={`detail-card ${isPrivateJob ? 'detail-card-private' : ''}`}>
              <h3>{factsTitle}</h3>
              <p><strong>Posting Date:</strong> {formatDate(job.postDate)}</p>
              <p><strong>Deadline:</strong> {formatDate(job.deadline)}</p>
              <p><strong>Source:</strong> {job.source}</p>
              <p><strong>Category:</strong> {job.category}</p>
              <p><strong>Type of Job:</strong> {job.employmentType || '-'}</p>
              <p><strong>Location:</strong> {job.city}, {provinceText}, {countryText}</p>

              <div className="detail-actions">
                {canApply && <a href={applyUrl} data-pjh-application="true" target="_blank" rel="noreferrer" className="action-btn">{applyButtonLabel}</a>}
                <Link to={parentTo} className="action-btn secondary">{backButtonLabel}</Link>
              </div>
            </aside>
          </div>
        </article>
      )}

      {!isPrivateJob && (
        <>
          {posterImage && <section className="panel">
            <h2 className="panel-title">{posterTitle}</h2>
            <div className="poster-page">
              <p className="poster-note-green">Please click the image to view it in original size.</p>
              <div className="poster-wrap">
                <a href={posterImage} target="_blank" rel="noreferrer">
                  <img src={posterImage} alt={`${job.title} poster`} loading="lazy" decoding="async" />
                </a>
              </div>
              <p className="poster-note-red">Please click the link given near the end of this webpage for further details.</p>
              <p className="poster-note-green">Please click the image to view it in original size.</p>

              <div className="poster-share-box">
                <h3>Share This Ad With Your Friends</h3>
                <div className="poster-share-links">
                  <a href={facebookShare} target="_blank" rel="noreferrer" aria-label="Share on Facebook">f</a>
                  <a href={xShare} target="_blank" rel="noreferrer" aria-label="Share on X">X</a>
                  <a href={emailShare} aria-label="Share by Email">@</a>
                </div>
              </div>
            </div>
          </section>}

          <section className="panel bottom-keywords-panel">
            <p className="bottom-label">Keywords:</p>
            <ul>
              {displayKeywords.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          {canApply && <section className="panel bottom-apply-panel">
            <h2>{job.title}</h2>
            <p>{bottomApplyCopy}</p>
            <p>
              <a href={applyUrl} data-pjh-application="true" target="_blank" rel="noreferrer">{applyUrl}</a>
            </p>
          </section>}
        </>
      )}

      {!isPrivateJob && (
        <section className="panel related-panel">
          <h2 className="panel-title">Related Jobs</h2>
          <ul className="related-list">
            {relatedJobs.map((item) => (
              <li key={item.id}>
                <Link to={`/job/${item.id}`}>{item.title}</Link>
                <span>{item.organization}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

export default JobDetailPage
