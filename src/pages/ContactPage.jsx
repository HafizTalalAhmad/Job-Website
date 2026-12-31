import React, { useState } from 'react'
import Breadcrumbs from '../components/Breadcrumbs'
import { Link } from 'react-router-dom'
import { contactIntro } from '../data/editorial'
import { createContactMessage, createSubscriber } from '../lib/jobsApi'

function ContactPage() {
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    subject: '',
    message: ''
  })
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [subscribeError, setSubscribeError] = useState('')
  const [isSubscribing, setIsSubscribing] = useState(false)

  const onChange = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitted(false)
    setSubmitError('')

    setIsSubmitting(true)
    try {
      await createContactMessage(form)
      setSubmitted(true)
      setForm({ fullName: '', email: '', subject: '', message: '' })
    } catch (error) {
      setSubmitError(error.message || 'Unable to submit your message right now.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubscribe = async (event) => {
    event.preventDefault()
    setSubscribed(false)
    setSubscribeError('')
    if (!email.trim()) return
    setIsSubscribing(true)
    try {
      await createSubscriber({ email, source: 'contact' })
      setSubscribed(true)
      setEmail('')
    } catch (error) {
      setSubscribeError(error.message || 'Unable to save subscription right now.')
    } finally {
      setIsSubscribing(false)
    }
  }

  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel contact-modern">
        <div className="contact-left">
          <h1 className="panel-title">Contact Us</h1>
          <p className="panel-intro">{contactIntro}</p>
          <form className="contact-form" onSubmit={handleSubmit}>
            <input
              type="text"
              aria-label="Full name" autoComplete="name" placeholder="Full Name"
              maxLength={120}
              value={form.fullName}
              onChange={(e) => onChange('fullName', e.target.value)}
              required
            />
            <input
              type="email"
              aria-label="Email address" autoComplete="email" placeholder="Email Address"
              maxLength={254}
              value={form.email}
              onChange={(e) => onChange('email', e.target.value)}
              required
            />
            <input
              type="text"
              aria-label="Subject" placeholder="Subject"
              maxLength={200}
              value={form.subject}
              onChange={(e) => onChange('subject', e.target.value)}
              required
            />
            <textarea
              aria-label="Message" placeholder="Message"
              maxLength={5000}
              rows="6"
              value={form.message}
              onChange={(e) => onChange('message', e.target.value)}
              required
            />
            <button type="submit" className="load-more-btn" disabled={isSubmitting}>
              {isSubmitting ? 'Submitting...' : 'Submit'}
            </button>
          </form>
          {submitted && <p className="form-success" role="status">Your message has been submitted.</p>}
          {submitError && <p className="form-error" role="alert">{submitError}</p>}
        </div>

        <aside className="contact-right">
          <h3>Contact Information</h3>
          <p>Please use the contact form to reach the site administrator.</p>

          <p>See our <Link to="/privacy">Privacy Policy</Link> for how submitted information is handled.</p>

          <div className="contact-subscribe">
            <h4>Register for future job alerts</h4>
            <p>Email alerts are currently paused.</p>
            <form onSubmit={handleSubscribe}>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label="Email for future alerts" autoComplete="email" placeholder="Enter your email"
                  maxLength={254}
                required
              />
              <button type="submit" disabled={isSubscribing}>{isSubscribing ? 'Saving...' : 'Subscribe'}</button>
            </form>
            {subscribed && <p>Interest registered. Email alerts remain paused.</p>}
            {subscribeError && <p className="form-error">{subscribeError}</p>}
          </div>
        </aside>
      </section>
    </main>
  )
}

export default ContactPage


