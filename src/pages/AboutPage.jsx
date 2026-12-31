import React from 'react'
import { Link } from 'react-router-dom'
import Breadcrumbs from '../components/Breadcrumbs'
import { aboutSections } from '../data/editorial'

function AboutPage() {
  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel about-panel">
        <h1 className="panel-title">About Pakistan Jobs Hub</h1>
        {aboutSections.map(section => <section key={section.title}><h2>{section.title}</h2><p>{section.text}</p></section>)}
        <p><a href="/career-guides/">Explore career guides</a> · <Link to="/contact">Contact Us</Link> · <Link to="/privacy">Privacy Policy</Link></p>
      </section>
    </main>
  )
}
export default AboutPage
