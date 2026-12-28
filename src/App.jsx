import React, { lazy, Suspense, useEffect, useState } from 'react'
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import Header from './components/Header'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import BookmarkPrompt from './components/BookmarkPrompt'
import { JobsProvider } from './context/JobsContext'
import HomePage from './pages/HomePage'
import ListingPage from './pages/ListingPage'
import JobDetailPage from './pages/JobDetailPage'
const ArchivesPage = lazy(() => import('./pages/ArchivesPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const BlogPage = lazy(() => import('./pages/BlogPage'))
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const PostJobPage = lazy(() => import('./pages/PostJobPage'))
const JobEditorPage = lazy(() => import('./pages/JobEditorPage'))
const AccountSetupPage = lazy(() => import('./pages/AccountSetupPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const DepartmentsPage = lazy(() => import('./pages/DepartmentsPage'))
const DepartmentJobsPage = lazy(() => import('./pages/DepartmentJobsPage'))
const TaxonomyDirectoryPage = lazy(() => import('./pages/TaxonomyDirectoryPage'))
const TaxonomyJobsPage = lazy(() => import('./pages/TaxonomyJobsPage'))
import FeedbackPrompt from './components/FeedbackPrompt'
import AnalyticsConsent from './components/AnalyticsConsent'

function AppContent({ authSetup }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('jobs_theme') || 'light')
  const [showBookmarkPrompt, setShowBookmarkPrompt] = useState(false)
  const [isPageBookmarked, setIsPageBookmarked] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (location.pathname !== '/account-setup') authSetup?.clear()
  }, [location.pathname, authSetup])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('jobs_theme', theme)
  }, [theme])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname, location.search])

  useEffect(() => {
    const savedPages = JSON.parse(localStorage.getItem('jobs_bookmarked_pages') || '[]')
    setIsPageBookmarked(savedPages.includes(location.pathname))
  }, [location.pathname])

  useEffect(() => {
    if (location.state?.bookmarkPrompt) {
      setShowBookmarkPrompt(false)
      const timer = window.setTimeout(() => {
        setShowBookmarkPrompt(true)
      }, 3000)
      navigate(`${location.pathname}${location.search}`, { replace: true })
      return () => window.clearTimeout(timer)
    }
  }, [location.pathname, location.search, location.state, navigate])

  const onConfirmBookmark = () => {
    const savedPages = JSON.parse(localStorage.getItem('jobs_bookmarked_pages') || '[]')

    if (!savedPages.includes(location.pathname)) {
      localStorage.setItem('jobs_bookmarked_pages', JSON.stringify([...savedPages, location.pathname]))
    }

    setIsPageBookmarked(true)
    setShowBookmarkPrompt(true)
  }

  const onToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  return (
    <>
      <Header theme={theme} onToggleTheme={onToggleTheme} />
      <Navbar />
      <div className="page-shell">
        <div className="with-side-ads">
          <div className="route-zone">
            <Suspense fallback={<main className="container page-block" role="status">Loading page…</main>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route
                path="/jobs/government"
                element={<ListingPage mode="government" title="Government Jobs" description="Latest government jobs across Pakistan." />}
              />
              <Route
                path="/jobs/private"
                element={<ListingPage mode="private" title="Private Jobs" description="Latest private jobs across Pakistan." />}
              />
              <Route
                path="/jobs/all"
                element={<ListingPage mode="all" title="All Jobs" description="All latest jobs across Pakistan in one place." />}
              />
              <Route path="/jobs/date" element={<TaxonomyDirectoryPage mode="date" />} />
              <Route path="/jobs/date/:value" element={<TaxonomyJobsPage mode="date" />} />
              <Route path="/jobs/location" element={<TaxonomyDirectoryPage mode="location" />} />
              <Route path="/jobs/location/:value" element={<TaxonomyJobsPage mode="location" />} />
              <Route path="/jobs/profession" element={<TaxonomyDirectoryPage mode="profession" />} />
              <Route path="/jobs/profession/:value" element={<TaxonomyJobsPage mode="profession" />} />
              <Route path="/jobs/industry" element={<TaxonomyDirectoryPage mode="industry" />} />
              <Route path="/jobs/industry/:value" element={<TaxonomyJobsPage mode="industry" />} />
              <Route path="/jobs/organization" element={<DepartmentsPage />} />
              <Route path="/jobs/departments/:slug" element={<DepartmentJobsPage />} />
              <Route path="/jobs/newspaper" element={<TaxonomyDirectoryPage mode="newspaper" />} />
              <Route path="/jobs/newspaper/:value" element={<TaxonomyJobsPage mode="newspaper" />} />
              <Route path="/job/:id" element={<JobDetailPage />} />
              <Route path="/admin" element={<PostJobPage />} />
              <Route path="/editor" element={<JobEditorPage />} />
              <Route path="/account-setup" element={<AccountSetupPage setup={authSetup} />} />
              <Route path="/archives" element={<ArchivesPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:id" element={<BlogPostPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            </Suspense>
            {isPageBookmarked && <div className="page-bookmark-badge">Bookmarked</div>}
            <BookmarkPrompt
              open={showBookmarkPrompt}
              onClose={() => setShowBookmarkPrompt(false)}
              onConfirm={onConfirmBookmark}
              isBookmarked={isPageBookmarked}
            />
            {location.pathname !== '/contact' && location.pathname !== '/admin' && location.pathname !== '/editor' && location.pathname !== '/account-setup' && <FeedbackPrompt />}
            {location.pathname !== '/admin' && location.pathname !== '/editor' && location.pathname !== '/account-setup' && (
              <section className="disclaimer-strip">
                <p>
                  Pakistan Jobs Hub provides vacancy information for job seekers. Always verify the original employer notice, eligibility and closing date before applying. Pakistan Jobs Hub is not the hiring authority.
                </p>
              </section>
            )}
            <AnalyticsConsent location={location} />
            <Footer />
          </div>
        </div>
      </div>
    </>
  )
}

function App({ authSetup }) {
  return (
    <HashRouter>
      <JobsProvider>
        <AppContent authSetup={authSetup} />
      </JobsProvider>
    </HashRouter>
  )
}

export default App
