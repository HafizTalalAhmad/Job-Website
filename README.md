# Pakistan Jobs Service Board

Pakistan Jobs Hub is a responsive job portal for discovering government and private job opportunities across Pakistan. It provides searchable listings, organization and taxonomy pages, job posters, archives, blog content, and a protected admin area for managing jobs and subscribers.

## Features

- Government, private, and all-job listings
- Search and filters for location, profession, industry, organization, newspaper, category, and posting date
- Job detail pages with requirements, application procedure, and related jobs
- Department pages and newspaper/date/location taxonomy directories
- Monthly archives and featured-job sections
- Job poster uploads and detailed job posting forms
- Supabase-backed public jobs, contact messages, and subscribers
- Supabase Auth for administrator sign-in
- Administrator-only alert-review and automatic archive Edge Functions (outgoing email delivery paused pending owner approval)
- Dark and light themes, bookmarks, and explicit development-only browser-local demo mode

## Contributing

Contributions are welcome. For changes:

1. Create a focused feature or fix branch.
2. Run `npm run build`.
3. Open a pull request with the behavior and testing summary.

## Security rollout

See [Phase 1 deployment and staging checklist](docs/phase-1-rollout.md) before configuring or deploying Supabase. Use Node.js 24 and run `npm test` for regression tests.
