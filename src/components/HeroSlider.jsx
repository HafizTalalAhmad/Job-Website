import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import fpscImage from '../../img/FPSC.jfif'
import ghqImage from '../../img/GHQ.jfif'
import isprImage from '../../img/ISPR.jfif'
import ppscImage from '../assets/department-logos-official/ppsc.ico'

const slides = [
  {
    id: 'slide-1',
    department: 'Federal Public Service Commission',
    cta: '/jobs/government',
    tone: 'federal',
    image: fpscImage
  },
  {
    id: 'slide-2',
    department: 'General Headquarters',
    cta: '/jobs/date',
    tone: 'defence',
    image: ghqImage
  },
  {
    id: 'slide-3',
    department: 'Inter-Services Public Relations',
    cta: '/jobs/government',
    tone: 'signals',
    image: isprImage
  },
  {
    id: 'slide-4',
    department: 'Punjab Public Service Commission',
    cta: '/jobs/profession',
    tone: 'provincial',
    image: ppscImage
  }
]

function HeroSlider({ jobs = [] }) {
  const [activeIndex, setActiveIndex] = useState(0)

  const latestNews = useMemo(
    () =>
      [...jobs]
        .sort((a, b) => (a.postDate < b.postDate ? 1 : -1))
        .slice(0, 8),
    [jobs]
  )

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length)
    }, 5000)

    return () => window.clearInterval(timer)
  }, [])

  const activeSlide = slides[activeIndex]

  return (
    <section className="hero-slider" aria-label="Homepage highlights">
      <Link to={activeSlide.cta} className={`hero-slide hero-slide-${activeSlide.tone}`} aria-label={activeSlide.department}>
        {activeSlide.tone === 'provincial' ? <span className="hero-compact-highlight"><img src={activeSlide.image} width="86" height="86" alt="" decoding="async" /><strong>{activeSlide.department}</strong><span>Browse current vacancies</span></span> : <img src={activeSlide.image} alt={activeSlide.department} className="hero-slide-full-image" decoding="async" /> }
      </Link>
      {!!latestNews.length && (
        <div className="hero-news-banner" aria-label="Latest news updates">
          <span className="hero-news-label">Latest News</span>
          <div className="hero-news-marquee">
            <div className="hero-news-track">
              {[...latestNews, ...latestNews].map((job, index) => (
                <Link key={`${job.id}-${index}`} to={`/job/${job.id}`} className="hero-news-item">
                  {job.title}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="hero-slide-dots">
        {slides.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            className={`hero-dot${index === activeIndex ? ' active' : ''}`}
            aria-label={`Show slide ${index + 1}`}
            onClick={() => setActiveIndex(index)}
          />
        ))}
      </div>
    </section>
  )
}

export default HeroSlider
