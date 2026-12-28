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
        {ANALYTICS_ENABLED ? <p>With your explicit consent, Google Analytics measures limited public vacancy page categories and application-link clicks. Google may process pseudonymous device and usage information; we do not send account identifiers, application URLs, emails, or search terms. Advertising features are disabled. You can withdraw consent using the analytics control on this page. See <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google's Privacy Policy</a>.</p> : <p>Third-party visitor analytics is not enabled.</p>}
      </section>
    </main>
  )
}

export default PrivacyPage
