import React from 'react'
import Breadcrumbs from '../components/Breadcrumbs'

function AboutPage() {
  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel about-panel">
        <h1 className="panel-title">About Pakistan Jobs Hub</h1>
        <p>
          Pakistan Jobs Hub is an independent job information website for government and private sector vacancies in Pakistan.
        </p>
        <p>
          Published listings include employer and application information from vacancy notices. Applicants should confirm requirements and closing dates with the original employer. The website is not a hiring authority.
        </p>
      </section>
    </main>
  )
}

export default AboutPage
