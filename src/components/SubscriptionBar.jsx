import React, { useState } from 'react'
import { createSubscriber } from '../lib/jobsApi'

function SubscriptionBar() {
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
      await createSubscriber({ email, source: 'subscription_bar' })
      setDone(true)
      setEmail('')
    } catch (submitError) {
      setError(submitError.message || 'Unable to save subscription.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="subscription-wrap">
      <div className="container subscription-inner">
        <div>
          <h3>Register for future job alerts</h3>
          <p>Email alerts are currently paused. You can register your interest for future updates.</p>
        </div>
        <form onSubmit={onSubmit} className="subscription-form">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            maxLength={254}
            required
          />
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving...' : 'Subscribe'}</button>
        </form>
        {done && <span className="subscribed-msg">Interest registered. Email alerts remain paused.</span>}
        {error && <span className="form-error">{error}</span>}
      </div>
    </section>
  )
}

export default SubscriptionBar
