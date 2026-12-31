import React from 'react'
import { Link } from 'react-router-dom'
import { sortJobs } from '../utils/jobs'
import HeroSlider from '../components/HeroSlider'
import FeaturedJobs from '../components/FeaturedJobs'
import { useJobs } from '../context/JobsContext'
import { blogPosts } from '../data/blogPosts'
import { departmentDirectory } from '../data/departments'

function HomePage() {
  const { jobs, isLoadingJobs, jobsError } = useJobs()

  const starterCards = [
    {
      title: 'All Jobs',
      description: 'See all jobs in one place.',
      to: '/jobs/all'
    },
    {
      title: 'Latest Government Jobs',
      description: 'Open the newest government jobs first.',
      to: '/jobs/government'
    },
    {
      title: 'Private Jobs',
      description: 'Open the newest private jobs first.',
      to: '/jobs/private'
    }
  ]

  const popularDepartments = departmentDirectory.slice(0, 10)
  const popularCities = [...new Set(jobs.map((job) => job.city).filter(Boolean))].slice(0, 8)
  const popularProfessions = [...new Set(jobs.map((job) => job.category).filter(Boolean))].slice(0, 8)
  const popularSources = [...new Set(jobs.map((job) => job.source).filter(Boolean))].slice(0, 6)
  const newsUpdates = sortJobs(jobs, 'latest').slice(0, 4)

  return (
    <>
      <div className="container">
        <section className="home-guide-hero panel">
          <div className="home-guide-copy">
            <span className="section-kicker">Start Here</span>
            <h1 className="panel-title">Find Jobs in Pakistan in a Simple Way</h1>
            <p className="panel-intro">
              Start with one option below and we will guide you to the right jobs.
            </p>
            <div className="home-hero-entry-grid">
              {starterCards.map((card) => (
                <Link key={card.title} to={card.to} state={{ bookmarkPrompt: true }} className="home-hero-entry-card">
                  <h3>{card.title}</h3>
                  <p>{card.description}</p>
                  <span>Open</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <HeroSlider jobs={jobs} />
        {!jobs.length && <section className="panel"><p role="status">{isLoadingJobs ? 'Loading vacancies…' : jobsError ? 'Unable to load vacancies. Please try again later.' : 'No current vacancies are listed. New notices will appear after administrator review.'}</p><Link to="/archives">Browse closed vacancies</Link></section>}
      </div>

      <main className="container layout">
        <section className="content">
          <section className="home-featured-layout">
            <FeaturedJobs jobs={jobs} className="home-featured-panel" />
            <section className="panel home-latest-updates-panel">
              <div className="panel-head-row">
                <h2 className="panel-title">Latest Updates</h2>
                <span>{newsUpdates.length ? 'Current notices' : 'No current notices'}</span>
              </div>
              <div className="home-latest-updates-marquee">
                <div className="home-latest-updates-track">
                  {[...newsUpdates, ...newsUpdates].map((job, index) => (
                    <Link key={`${job.id}-${index}`} to={`/job/${job.id}`} className="home-latest-update-line">
                      <span className="home-latest-update-bullet">•</span>
                      <span>{job.postDate} | {job.source} | {job.title} | {job.organization} | {job.city}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </section>

          <section className="home-explore-grid">
            <section className="panel home-popular-panel">
              <h2 className="panel-title">Popular Departments</h2>
              <div className="department-inline-list">
                {popularDepartments.map((department) => (
                  <Link key={department.slug} to={`/jobs/departments/${department.slug}`} className="department-pill">
                    {department.name}
                  </Link>
                ))}
              </div>
            </section>
            <section className="panel home-popular-panel">
              <h2 className="panel-title">Popular Cities</h2>
              <div className="department-inline-list">
                {popularCities.map((city) => (
                  <Link key={city} to={`/jobs/location/${encodeURIComponent(city)}`} className="department-pill">
                    {city}
                  </Link>
                ))}
              </div>
            </section>
            <section className="panel home-popular-panel">
              <h2 className="panel-title">Popular Professions</h2>
              <div className="department-inline-list">
                {popularProfessions.map((profession) => (
                  <Link key={profession} to={`/jobs/profession/${encodeURIComponent(profession)}`} className="department-pill">
                    {profession}
                  </Link>
                ))}
              </div>
            </section>
            <section className="panel home-popular-panel">
              <h2 className="panel-title">Popular Newspapers</h2>
              <div className="department-inline-list">
                {popularSources.map((source) => (
                  <Link key={source} to={`/jobs/newspaper/${encodeURIComponent(source)}`} className="department-pill">
                    {source}
                  </Link>
                ))}
              </div>
            </section>
          </section>

          <section className="panel"><h2 className="panel-title">Official government vacancy sources</h2><p>Check the original notice and application deadline directly.</p><ul><li><a href="https://www.njp.gov.pk/" target="_blank" rel="noreferrer">National Jobs Portal (NJP)</a></li><li><a href="https://www.fpsc.gov.pk/" target="_blank" rel="noreferrer">Federal Public Service Commission (FPSC)</a></li><li><a href="https://www.ppsc.gop.pk/" target="_blank" rel="noreferrer">Punjab Public Service Commission (PPSC)</a></li><li><a href="https://spsc.gov.pk/" target="_blank" rel="noreferrer">Sindh Public Service Commission (SPSC)</a></li><li><a href="https://www.kppsc.gov.pk/advertisement" target="_blank" rel="noreferrer">Khyber Pakhtunkhwa Public Service Commission (KPPSC)</a></li><li><a href="https://www.bpsc.gob.pk/" target="_blank" rel="noreferrer">Balochistan Public Service Commission (BPSC)</a></li></ul></section>
          <section className="panel"><h2 className="panel-title">Career and application guides</h2><ul>{blogPosts.slice(0, 3).map(post => <li key={post.id}><a href={`/career-guides/${post.id}/`}>{post.title}</a> — {post.excerpt}</li>)}</ul><a href="/career-guides/">View all career guides</a></section>
          <section className="about-strip top-align-block">
            <p>
              <strong>About Us:</strong> Pakistan Jobs Hub is an independent job information service, not a government agency. <Link to="/about">Learn how we review and publish vacancies.</Link>
            </p>
          </section>
        </section>
      </main>
    </>
  )
}

export default HomePage
