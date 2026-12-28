import React, { useMemo, useState } from 'react'
import { paginate } from '../utils/pagination'
import RecordPagination from '../components/RecordPagination'
import { groupArchivesByMonth, sortJobs } from '../utils/jobs'
import ArchiveList from '../components/ArchiveList'
import Breadcrumbs from '../components/Breadcrumbs'
import { useJobs } from '../context/JobsContext'

function ArchivesPage() {
  const { archivedJobs, isLoadingJobs, jobsError } = useJobs()
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [pageNumber, setPageNumber] = useState(1)

  const rangedJobs = useMemo(() => {
    return archivedJobs.filter((job) => {
      const inDateRange =
        (!fromDate || job.postDate >= fromDate) &&
        (!toDate || job.postDate <= toDate)

      return inDateRange
    })
  }, [archivedJobs, fromDate, toDate])

  const page = useMemo(() => paginate(sortJobs(rangedJobs, 'latest'), pageNumber, 50), [rangedJobs, pageNumber])
  const archiveGroups = useMemo(() => groupArchivesByMonth(page.items), [page])

  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel">
        <h1 className="panel-title">Jobs Archive</h1>
        <p className="panel-intro">Browse closed or archived vacancies month by month. Applications are no longer promoted.</p>
        <div className="archive-filter-row">
          <label>
            From Date
            <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPageNumber(1) }} />
          </label>
          <label>
            To Date
            <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPageNumber(1) }} />
          </label>
        </div>
      </section>
      {isLoadingJobs ? <section className="panel" role="status">Loading archived vacancies…</section> :
       jobsError ? <section className="panel" role="alert">Unable to load archived vacancies. Please refresh and try again.</section> :
       !page.total ? <section className="panel">No archived vacancies match this date range.</section> :
       <><ArchiveList archiveGroups={archiveGroups} /><RecordPagination label="Archive" page={page} onChange={setPageNumber} /></>}
    </main>
  )
}

export default ArchivesPage
