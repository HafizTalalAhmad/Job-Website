# Phase 1: security and functionality rollout

This is a **staged change to an existing Supabase project**, not a database
bootstrap. Do not apply directly to production without a backup and a
successful staging test. The application and migration must be rolled out
together; the old admin UI will not work correctly with the stricter policies.

## Authorize trusted administrators first

An administrator is a real Supabase Auth account whose **server-controlled**
`app_metadata.jobs_admin` is the boolean `true`. An ordinary authenticated
account, or an account setting a value in editable user metadata, is not an
administrator. Use the Supabase Admin API from a trusted server or the SQL
editor as project owner to set this value for each independently verified
administrator UUID. Do not run an unrestricted UPDATE of auth.users.
For example, after replacing the placeholder with an independently confirmed ID:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || '{"jobs_admin":true}'::jsonb
where id = '<verified-admin-uuid>'::uuid;
```

Review the selected administrator(s); sign out and sign in after changing the
claim, since existing access tokens may retain the previous claim until expiry.
The browser uses sessionStorage and refreshes the session before expiration.
It no longer accepts a production frontend passcode. Only development builds
with VITE_ENABLE_LOCAL_DEMO=true and no configured Supabase can use a local demo.

## Before migration

- Save a database backup and export existing grants/RLS policies (including
  storage), and record current Edge Function and scheduler configuration.
- Confirm the existing tables are `jobs_public`, `contact_messages`, and
  `subscribers`, and that their columns and types match the repository's API.
  The migration is intentionally fail-closed if core tables are absent.
- Confirm the poster bucket is the public `job-posters` bucket. If a different
  VITE_SUPABASE_POSTER_BUCKET is used, adapt the migration to that exact bucket
  **before** rollout, review its other consumers and test with staging.
- Check for duplicate email addresses using:
  `select lower(btrim(email)), count(*) from public.subscribers group by 1 having count(*) > 1;`
  Resolve duplicates with a data owner, preserving consent history; the
  migration does not silently delete subscriptions.
- Confirm that public contact/subscriber table defaults and columns match the
  policies, and that the app-specific tables are not used by another service
  requiring existing policies.

Apply `supabase/migrations/202612270001_phase1_security.sql` on staging first.
It replaces existing policies on the three identified app-owned tables and
adds scoped, restrictive policies for the poster bucket. Anonymous writes are
limited to validated contact inserts with no read-back and a write-only
subscription RPC that does not disclose whether an address already exists; only
trusted administrators can read private data or change jobs. The service role
is reserved for trusted Edge Functions. It also installs a basic per-email
contact submission throttle and a durable alert dispatch table.

## Edge Functions

Configure a high-entropy server-side JOBS_CRON_SECRET (at least 32 characters).
Supabase injects its URL, anon key and service role key into Edge Functions.
Never place the service role or email provider credentials in the frontend
environment or source code. Outgoing email delivery is intentionally paused
pending the owner’s explicit approval of the external email processor.

Deploy the modified functions and shared helper to staging, then production
after testing. Both functions implement their own verification of Supabase
access tokens (via Auth and server-controlled app_metadata), and the archive
function also supports a dedicated scheduler secret. If using
`supabase functions deploy <function> --no-verify-jwt` to support the scheduler
or non-legacy keys, keep the function's internal authorization checks intact.
The archive cron must POST with the dedicated `x-jobs-cron-secret` set from a
secure scheduler secret store (never hardcoded in source). An external request
without an admin token or scheduler secret must be rejected.

The email endpoint receives only the persisted job ID and validates the
canonical job. It records an `awaiting_approval` dispatch, without reading
subscriber addresses or contacting an email provider. No delivery worker is
scheduled; administrators must explicitly review the pending records when
delivery is authorized later. The UI reports the pause without claiming
the message was sent. CSV imports do not trigger alerts automatically.
Users may request unsubscribe (or reactivation) via support. Automated consent
and opt-out workflows and network-level bot protection remain enhancements.

## Validation checklist (staging, no real subscriber list)

1. Sign in with a regular user; verify admin dashboard and all privileged DB
   operations are denied; try app/user metadata distinctions.
2. Sign in with a verified admin; create, update, archive and delete a job.
   Check row deletion is confirmed before its poster is removed. Simulate
   failed row update; confirm the original poster remains available.
3. As an anonymous browser, submit a contact form and subscribe with a
   synthetic email. Confirm success; verify anon roles cannot select, patch
   or delete contact/subscriber rows, modify jobs, or write/delete posters.
4. Attempt repeated public contact submissions for the same synthetic email;
   confirm the throttle. Confirm the production build fails closed if
   Supabase is not configured (no fake jobs, no fake successful submissions).
5. Verify anonymous and ordinary authenticated alert requests are denied,
   invalid jobs are rejected, an admin queues only the canonical job ID, and
   repeated requests do not create duplicates. Confirm the function does not
   query subscribers or make any outbound email-provider request.
6. Verify unauthorized archive requests are denied and an authorized test
   scheduler archives only jobs with deadlines at least 30 days past.
7. Verify sign-out, token expiration/refresh, smoke-test frontend navigation
   and public/admin data, and monitor logs for failures.
8. Run `npm test` and `npm run build`. Test the migration in a real staging
   Supabase SQL editor or disposable database; the mocked tests don't prove
   production RLS or Edge deployment.

## Rollback

Retain the previous deployment and backup/export of database policies/grants.
If rollout fails, stop the scheduler and keep email dispatch paused, then restore
the previous application/Edge Function version and carefully restore the
appropriate prior database permissions from the reviewed export. Do not
blindly drop role restrictions or the dispatch history. New uploads whose
database write has uncertain network outcome are retained for manual cleanup
rather than risking loss of a live poster.
