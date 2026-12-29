import React from 'react'
import Breadcrumbs from '../components/Breadcrumbs'
import { ANALYTICS_ENABLED } from '../components/AnalyticsConsent'

function PrivacyPage() {
  return (
    <main className="container page-block">
      <Breadcrumbs />
      <section className="panel about-panel legal-panel">
        <h1 className="panel-title">Privacy Policy</h1>
        <p>
          Pakistan Jobs Hub keeps personal information limited to what users choose to submit, such as contact form
          messages and subscription email addresses.
        </p>
        <p>
          We use that information only to manage contact responses, subscriptions, and basic website operations. We do
          not intentionally collect unnecessary personal information.
        </p>
        <p>
          Email alerts are currently paused. If you want your subscription or contact details removed, use the website’s contact form.
        </p>
        <p>
          Users should avoid sharing sensitive information in contact forms unless it is necessary for their request. The website uses browser storage for preferences and administrator sessions. Advertising is not enabled.
        </p>
        <p>We also count public page loads and application-link clicks without cookies or visitor identifiers. Only broad categories and event types reach our Supabase counter; it stores combined counts in 15-minute intervals, not individual browsing records. Aggregate totals are shared with Google Analytics for site statistics. Browser privacy signals are respected; technical connection metadata may be processed by our hosting provider. No advertising or personal profiling is enabled.</p>
        {ANALYTICS_ENABLED ? <p>With your explicit consent, Google Analytics measures limited public vacancy page categories and application-link clicks. The consented category and event type pass through our Supabase backend, which forwards them to Google with a newly generated random identifier for each event. We do not forward visitor IP addresses, device information, account identifiers, application URLs, emails, search terms, or exact job identifiers to Google. Supabase may process technical connection information as part of hosting the endpoint. These are event counts, not reliable unique-visitor counts. Advertising features are disabled. You can withdraw consent using the analytics control on this page. See <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google's Privacy Policy</a>.</p> : <p>Optional Google Analytics page-view and application-click events are not enabled.</p>}
      </section>
    </main>
  )
}

export default PrivacyPage
