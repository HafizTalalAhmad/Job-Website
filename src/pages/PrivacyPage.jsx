import React from 'react'
import Breadcrumbs from '../components/Breadcrumbs'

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
          Users should avoid sharing sensitive information in contact forms unless it is necessary for their request. The website uses browser storage for preferences and administrator sessions. Advertising and third-party visitor analytics are not enabled. This policy must be updated, and any required privacy and consent controls must be reviewed, before either is activated.
        </p>
      </section>
    </main>
  )
}

export default PrivacyPage
