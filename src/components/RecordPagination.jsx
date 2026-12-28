import React from 'react'

export default function RecordPagination({ page, onChange, label = 'Vacancies' }) {
  if (page.total === 0) return null
  return (
    <nav className="pagination-wrap" aria-label={label + ' pagination'}>
      <div className="pagination">
        <button type="button" className="page-btn" disabled={page.current <= 1} onClick={() => onChange(page.current - 1)}>
          Previous
        </button>
        <span className="page-info" aria-live="polite">
          {page.first}–{page.last} of {page.total} · Page {page.current} of {page.pageCount}
        </span>
        <button type="button" className="page-btn" disabled={page.current >= page.pageCount} onClick={() => onChange(page.current + 1)}>
          Next
        </button>
      </div>
    </nav>
  )
}
