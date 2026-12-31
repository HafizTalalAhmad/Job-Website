import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { jobs as seedJobs } from '../data/jobs'
import { isLocalDemo } from '../lib/supabaseAuth'
import {
  createPublicJob,
  deletePublicJob,
  fetchPublicJobs,
  fetchPublicJobById,
  fetchRelatedPublicJobs,
  hasSupabaseConfig,
  updatePublicJob
} from '../lib/jobsApi'

import { jobStatus, pakistanToday } from '../utils/jobQuality'

const JobsContext = createContext(null)

function dedupeJobs(allJobs) {
  const map = new Map()
  allJobs.forEach((job) => {
    map.set(job.id, job)
  })
  return [...map.values()]
}

function JobsProvider({ children }) {
  const [publicJobs, setPublicJobs] = useState([])
  const [adminInventory, setAdminInventory] = useState(false)
  const [jobsError, setJobsError] = useState('')
  const [loadedKey, setLoadedKey] = useState('')
  const { pathname } = useLocation()
  const [today, setToday] = useState(pakistanToday)
  const isAdminRoute = Boolean(matchPath('/admin', pathname))
  const detailId = matchPath('/job/:id', pathname)?.params?.id || ''
  const informational = /^\/(about|contact|blog|terms|privacy)(\/|$)/.test(pathname)
  const scope = informational ? 'informational' : isAdminRoute ? (adminInventory ? 'admin' : 'locked') : detailId ? 'detail' : matchPath('/archives', pathname) ? 'all' : 'open'
  const requestKey = [scope, today, detailId].join('|')
  const isLoadingJobs = loadedKey !== requestKey

  useEffect(() => {
    const refresh = () => setToday(pakistanToday())
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])

  useEffect(() => {
    let mounted = true
    const controller = new AbortController()
    setLoadedKey('')
    setJobsError('')
    if (scope === 'locked' || scope === 'informational') {
      setPublicJobs([])
      setLoadedKey(requestKey)
      return () => controller.abort()
    }
    if (scope === 'detail') {
      fetchPublicJobById(detailId,{signal:controller.signal})
        .then(job=>{
          if (!mounted) return
          setPublicJobs(job ? [job] : [])
          setJobsError('')
          setLoadedKey(requestKey)
          // Render the selected, freshly verified vacancy before suggestions.
          // A failed optional related query must not hide the selected vacancy.
          if (job) fetchRelatedPublicJobs(job,{day:today,signal:controller.signal})
            .then(related=>{ if (mounted) setPublicJobs([job,...related]) })
            .catch(()=>{})
        })
        .catch(error=>{
          if (!mounted) return
          setPublicJobs([])
          setJobsError(error.message || 'Unable to load vacancy.')
          setLoadedKey(requestKey)
        })
      return ()=>{mounted=false;controller.abort()}
    }
    fetchPublicJobs({ scope, day: today, signal: controller.signal })
      .then((rows) => {
        if (!mounted) return
        setPublicJobs(rows)
        setJobsError('')
      })
      .catch((error) => {
        if (!mounted) return
        setPublicJobs([])
        setJobsError(error.message || 'Unable to load public jobs.')
      })
      .finally(() => {
        if (mounted) setLoadedKey(requestKey)
      })
    return () => {
      mounted = false
      controller.abort()
    }
  }, [requestKey, scope, today, detailId])

  const visibleJobs = loadedKey === requestKey ? publicJobs : []
  const allJobs = useMemo(() => dedupeJobs([...(isLocalDemo ? seedJobs : []), ...visibleJobs]), [visibleJobs])
  const jobs = useMemo(() => allJobs.filter((job) => jobStatus(job, today) === 'open'), [allJobs, today])
  const archivedJobs = useMemo(() => allJobs.filter((job) => ['archived', 'expired'].includes(jobStatus(job, today))), [allJobs, today])

  const requireInventory = () => {
    if (scope !== 'admin' || isLoadingJobs || jobsError) throw new Error('Wait for the complete job inventory to load before making changes.')
  }

  const addJob = async (jobInput) => {
    requireInventory()
    const created = await createPublicJob(jobInput)
    setPublicJobs((prev) => [created, ...prev])
    return created
  }

  const editJob = async (jobId, jobInput) => {
    requireInventory()
    const updated = await updatePublicJob(jobId, jobInput)
    setPublicJobs((prev) => prev.map((job) => (job.id === jobId ? updated : job)))
    return updated
  }

  const removeJob = async (jobId) => {
    requireInventory()
    await deletePublicJob(jobId)
    setPublicJobs((prev) => prev.filter((job) => job.id !== jobId))
  }

  return (
    <JobsContext.Provider
      value={{
        jobs,
        isDetailPage: scope === 'detail',
        today,
        allJobs,
        archivedJobs,
        publicJobs: visibleJobs,
        setAdminInventory,
        addJob,
        editJob,
        removeJob,
        isLoadingJobs,
        jobsError,
        hasSupabaseConfig
      }}
    >
      {children}
    </JobsContext.Provider>
  )
}

function useJobs() {
  const ctx = useContext(JobsContext)
  if (!ctx) throw new Error('useJobs must be used within JobsProvider')
  return ctx
}

export { JobsProvider, useJobs }
