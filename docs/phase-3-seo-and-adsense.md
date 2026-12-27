# Phase 3: Search visibility and AdSense preparation

## Search visibility

The React hash routes (including /#/admin) remain unchanged. A production build also generates ordinary, crawlable HTML at:

- /vacancies/
- /vacancies/government/
- /vacancies/private/
- /vacancies/<stable job id>/

The generator reads only the public vacancy view with the existing public client credential. It never reads private accounts, contacts or subscribers and never writes to the database. The build fails if fetching public rows fails. No fallback sample jobs enter the production index.

Each eligible published vacancy has its own canonical URL, title, description, visible notice and application instructions. The live job detail is the application/status checkpoint. Single-role listings with known Pakistani location receive JobPosting JSON-LD; combined role notices or ambiguous locations do not. Missing facts (e.g. pay or exact work address) are not invented. Empty sector pages are noindex and omitted from the XML sitemap. Index dates follow Pakistan calendar time; expired and archived pages disappear from the next successful deployment. Live application status remains governed by the existing React app.

The GitHub Pages workflow refreshes the static index on main pushes, manual runs, and approximately every six hours. GitHub schedules can be delayed. A saved static page may lag early closures or edits until the next successful deployment; a visitor must check the live vacancy before applying. In Search Console, inspect sample live job URLs, submit the sitemap and check coverage and structured-data reports. Google does not guarantee indexing or rich-result appearance. For faster removals and new vacancies, consider a separately authorized Google Indexing API integration.

Official documentation:
- https://developers.google.com/search/docs/appearance/structured-data/job-posting
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview
- https://developers.google.com/search/apis/indexing-api/v3/quickstart

## AdSense (preparation only)

1. Establish an AdSense publisher account in the website owner's name. In AdSense Sites, add pakistanjobservice.com and follow the site's ownership verification and review process.
2. When the owner supplies the genuine publisher identifier (pub- plus 16 digits), set repository Actions variable ADSENSE_PUBLISHER_ID to it. The production generation script writes the corresponding ads.txt entry at the root; if unset no ads.txt is emitted. Never use a placeholder or someone else's publisher ID. The verification method and exact ads.txt entry must be checked against the AdSense dashboard.
3. Run the publication workflow and verify https://www.pakistanjobservice.com/ads.txt. Do not claim site approval until it is visible in the publisher account.
4. Publish useful, original and current vacancy content. The website must not be an empty catalogue or duplicate notices without helpful original information. Verify the contact workflow, privacy policy and applicable consent requirements before seeking review. Keep ad placements away from application buttons and administrative or private routes.
5. Only after publisher approval and a privacy/consent review, separately authorize implementing the ad code or consent-management tool. Do not enable third-party tracking or ad delivery merely for this preparation.

Official references:
- https://support.google.com/adsense/answer/12169212
- https://support.google.com/adsense/answer/12176698

No third-party advertising scripts are included in Phase 3. Existing outbound email alerts remain paused. No paid service, billing change, job publication or administrator change is included.

## Testing and rollback

Run npm test and npm run build. With public build configuration set, run node scripts/build-seo.mjs after the build to inspect generated pages and sitemap. Synthetic fixtures test HTML escaping, publication filtering, date boundaries, ambiguous listings, paging, sitemap and ads.txt behavior. The CI build also exercises the actual public vacancy endpoint. Redeploy the previous tested main commit to roll back if necessary; no database migration is involved.
