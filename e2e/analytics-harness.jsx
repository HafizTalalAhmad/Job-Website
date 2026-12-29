import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, useLocation } from 'react-router-dom'
import AnalyticsConsent from '../src/components/AnalyticsConsent.jsx'
function Harness() {
 const location = useLocation()
 return <><nav>
 <Link to="/">Home</Link>{' '}<Link to="/jobs/government">Government</Link>{' '}
 <Link to="/job/synthetic-job-id">Job</Link>{' '}<Link to="/admin">Admin</Link>{' '}
 <Link to="/editor">Editor</Link>{' '}<Link to="/account-setup">Setup</Link>{' '}
 <Link to="/jobs/all?search=synthetic-secret">Search</Link>{' '}<Link to="/privacy">Privacy</Link>
 </nav><main>{location.pathname.startsWith('/job/') && <a href="#/job/synthetic-job-id" data-pjh-application="true">Synthetic apply link</a>}</main>
 <AnalyticsConsent location={location}/></>
}
createRoot(document.getElementById('root')).render(<React.StrictMode><HashRouter><Harness/></HashRouter></React.StrictMode>)
