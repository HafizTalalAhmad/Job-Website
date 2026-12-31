import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { createSubscriber } from '../lib/jobsApi'
import { importantLinks } from '../data/siteLinks'

function Footer() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()
    setDone(false)
    setError('')
    if (!email.trim()) return
    setIsSubmitting(true)
    try {
      await createSubscriber({ email, source: 'footer' })
      setDone(true)
      setEmail('')
    } catch (submitError) {
      setError(submitError.message || 'Unable to save subscription.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <footer className="site-footer">
      <div className="container footer-modern">
        <section className="footer-brand">
          <span className="footer-kicker">Pakistan Government Jobs Portal</span>
          <h3>Pakistan Jobs Hub</h3>
          <p>Browse published government and private sector vacancies in Pakistan.</p>
          <Link to="/about">About Pakistan Jobs Hub</Link>
        </section>

        <section className="footer-links">
          <h4>Quick Links</h4>
          <ul>
            <li><a href="/vacancies/">Vacancy index</a></li>
            <li><Link to="/jobs/date">Jobs by Date</Link></li>
            <li><Link to="/jobs/government">Government Jobs</Link></li>
            <li><Link to="/jobs/location">Jobs by Location</Link></li>
            <li><Link to="/jobs/profession">Jobs by Profession</Link></li>
            <li><Link to="/jobs/newspaper">Jobs by Newspaper</Link></li>
            <li><Link to="/archives">Archives</Link></li>
            <li><Link to="/contact">Contact Us</Link></li>
          </ul>
        </section>

        <section className="footer-links">
          <h4>Important Links</h4>
          <ul>
            {importantLinks.map((item) => (
              <li key={item.label}>
                <a href={item.href} target="_blank" rel="noreferrer">{item.label}</a>
              </li>
            ))}
          </ul>
        </section>

        <section className="footer-subscribe">
          <h4>Subscribe For Alerts</h4>
          <p>Email alerts are paused. Register interest for future updates.</p>
          <form onSubmit={onSubmit}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label="Email for future alerts" autoComplete="email" placeholder="Enter your email"
              required
            />
            <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving...' : 'Subscribe'}</button>
          </form>
          {done && <span>Interest registered. Email alerts remain paused.</span>}
          {error && <span className="form-error">{error}</span>}
        </section>
      </div>

      <div className="container footer-row">
        <p>Copyright 2025-{new Date().getFullYear()} Pakistan Jobs Hub. All Rights Reserved.</p>
        <div className="footer-mini-links">
          <a href="/career-guides/">Career Guides</a>
          <Link to="/about">About</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/archives">Archives</Link>
          <Link to="/contact">Support</Link>
        </div>
      </div>
    </footer>
  )
}

export default Footer


