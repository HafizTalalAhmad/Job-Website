# Phase 2 – government vacancies and review workflow

## Source collection
Start with National Jobs Portal (NJP), FPSC and the provincial public service commissions (PPSC, SPSC, KPPSC and BPSC). Use official vacancy detail pages or original official advertisements, not third-party reposts. Where source access or dates cannot be confirmed, keep the candidate outside the publication list. No scraping around logins, rate limits or access restrictions. No application on behalf of job seekers.

## Administrator review
1. Gather the official vacancy URL, job title, organization, city/province (do not infer from employer headquarters), sector, employment type, posting date, deadline, role summary and application instructions.
2. Check amendments, cancellation notices and the deadline using Pakistan time. Confirm the original source.
3. Enter the vacancy in the authenticated Admin page, or use the existing CSV import template and preview. Fix missing required fields before import. The Apply Link should point to the original vacancy or official application instructions. Do not copy advertising imagery without permission.
4. Confirm source review in the publication prompt. The browser rejects placeholder titles/employers, invalid deadlines, future posting dates, unsafe URLs, and duplicate active title/employer/city/deadline combinations. The CSV import preflights the selected batch. Preview is not a stored server-side draft; maintain unapproved candidates separately.
5. Expired notices disappear immediately from active listings after the Pakistan closing date. Valid closed/archived notices remain historical, with no Apply CTA. Suspected placeholders and invalid records are excluded from public lists; admins retain access for correction or archiving. No records are deleted by this feature.
6. Job-alert delivery remains disabled. A new manual job may record a paused dispatch under the existing Phase 1 system.

## SEO
Home page metadata, canonical URL, robots.txt and sitemap.xml are provided for the existing GitHub Pages architecture. The homepage is the only sitemap URL because hash fragments are not independently crawlable. Separate crawlable job URLs, per-job server-generated JobPosting markup and a source-provenance database are intentionally future work; never emit markup for expired or unreviewed vacancies.

## Verification
Run `npm test` and `npm run build`; existing CI also checks Phase 1 database authorization. Validate direct legacy hash job links, empty and failed-load states, header search after asynchronous loading, closed notices and the authenticated admin review workflow before deployment.
