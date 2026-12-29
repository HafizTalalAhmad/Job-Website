# Phase 4 security release

- All active writes pass database publication and poster-reference validation; existing administrator/editor grants remain in effect.
- Public REST reads hide invalid records. Valid historic notices stay readable; staff may review/correct invalid rows.
- The admin route requests its inventory only after authentication, never with anonymous credentials.
- CSV exports quote and neutralize spreadsheet-formula prefixes. Imported active notices require a position; poster references must point to existing project storage.
- Dependency lock updated; CI audits dependencies, tests JavaScript and roles, builds the site, and verifies consent in Chromium. Workflow actions are pinned to reviewed release SHAs. CodeQL and Dependabot configuration added.
- No alert, advertising or visitor-data policy changes. No collection candidate may be published without administrator review.

## Release procedure
Run CI against disposable PostgreSQL before applying the publication migration. Check current row counts and validity; the migration changes policies and triggers, not records. Apply database changes only after the preflight and tested admin client release; verify anonymous views and administrator/editor privileges, cron, site and sitemap. For rollback of publication policies, preserve all earlier migrations, remove only the new trigger/policies/functions, restore the former public read policy and invoker live-view definition after review. Do not restore an unsafe client merely to undo a data policy.
