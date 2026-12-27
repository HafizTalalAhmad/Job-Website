-- Apply to an existing Pakistan Jobs Hub database only after taking a backup,
-- reviewing current policies/grants, and verifying the existing administrator allowlist.
-- See docs/phase-1-rollout.md. This migration is intentionally fail-closed.
begin;

do $$
begin
  if to_regclass('public.jobs_public') is null
     or to_regclass('public.contact_messages') is null
     or to_regclass('public.subscribers') is null
     or to_regclass('public.admin_users') is null then
    raise exception 'Expected existing Jobs Hub tables are missing; bootstrap the application schema first';
  end if;
  if not exists (select 1 from public.admin_users a join auth.users u on u.id = a.user_id) then
    raise exception 'Verify at least one existing trusted administrator before applying security policies';
  end if;
  if not exists (select 1 from storage.buckets where id = 'job-posters' and public = true) then
    raise exception 'Expected public job-posters storage bucket is missing or private';
  end if;
end $$;

-- Existing server-controlled allowlist is the single source of truth.
-- It is queried under the caller's own-row RLS policy, not via JWT metadata.
create or replace function public.is_jobs_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_jobs_admin() from public, anon, authenticated;
grant execute on function public.is_jobs_admin() to authenticated, service_role;

-- Existing permissive policies combine with OR, so merely adding stricter
-- policies would not undo a legacy allow-all policy. Replace policies on
-- these four application-owned tables; do not change other public tables.
do $$
declare
  p record;
  t text;
  cols text;
  seq text;
begin
  for p in select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in ('jobs_public','contact_messages','subscribers','admin_users')
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;

  foreach t in array array['jobs_public','contact_messages','subscribers','admin_users']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', t);
    -- Revoke any explicitly granted column privileges left by earlier setups.
    select string_agg(quote_ident(column_name), ', ') into cols
      from information_schema.columns where table_schema = 'public' and table_name = t;
    execute format('revoke all privileges (%s) on table public.%I from public, anon, authenticated', cols, t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    if t = 'admin_users' then
      -- Membership is managed by trusted project operators, never public clients.
      grant select (user_id) on public.admin_users to authenticated;
      continue;
    end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    seq := pg_get_serial_sequence(format('public.%I', t), 'id');
    if seq is not null then
      execute format('grant usage on sequence %s to authenticated, service_role', seq);
      if t = 'contact_messages' then
        execute format('grant usage on sequence %s to anon', seq);
      end if;
    end if;
  end loop;
end $$;

create policy admin_users_self_read on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.jobs_public to anon;
grant insert (full_name, email, subject, message) on public.contact_messages to anon;

-- Public job detail and archive pages are intentionally readable.
create policy jobs_public_read on public.jobs_public for select to anon, authenticated using (true);
create policy jobs_admin_insert on public.jobs_public for insert to authenticated
  with check ((select public.is_jobs_admin()));
create policy jobs_admin_update on public.jobs_public for update to authenticated
  using ((select public.is_jobs_admin())) with check ((select public.is_jobs_admin()));
create policy jobs_admin_delete on public.jobs_public for delete to authenticated
  using ((select public.is_jobs_admin()));

create policy messages_admin on public.contact_messages for all to authenticated
  using ((select public.is_jobs_admin())) with check ((select public.is_jobs_admin()));
create policy messages_public_insert on public.contact_messages for insert to anon with check (
    char_length(btrim(full_name)) between 1 and 120
    and char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and char_length(btrim(subject)) between 1 and 200
    and char_length(btrim(message)) between 1 and 5000
    and coalesce(is_read, false) = false
    and coalesce(reply_status, 'pending') = 'pending'
);

create policy subscribers_admin on public.subscribers for all to authenticated
  using ((select public.is_jobs_admin())) with check ((select public.is_jobs_admin()));
-- Stop duplicate subscriptions without exposing subscriber records. This
-- intentionally aborts on pre-existing case-insensitive duplicates; resolve
-- those with an administrator before rollout rather than deleting data.
create unique index if not exists subscribers_email_normalized_unique
  on public.subscribers ((lower(btrim(email))));

-- A write-only RPC avoids exposing account existence through duplicate
-- insert errors or subscriber reads. Existing inactive subscriptions are
-- not silently reactivated without renewed consent/admin review.
-- Keep privileged helpers in a non-exposed schema. The API-facing wrapper
-- is a security-invoker function; its helper can only insert one validated address.
create schema if not exists jobs_hub_private;
revoke all on schema jobs_hub_private from public, anon, authenticated;
grant usage on schema jobs_hub_private to anon, authenticated;
create or replace function jobs_hub_private.subscribe_to_job_alerts(p_email text, p_source text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  normalized text := lower(btrim(p_email));
begin
  if normalized is null or char_length(normalized) not between 3 and 254
    or normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_source is null or p_source not in ('website', 'contact', 'subscription_bar', 'footer') then
    raise exception 'Invalid subscription';
  end if;
  insert into public.subscribers(email, is_active, source)
    values (normalized, true, p_source) on conflict do nothing;
end;
$$;
revoke all on function jobs_hub_private.subscribe_to_job_alerts(text, text) from public, anon, authenticated;
grant execute on function jobs_hub_private.subscribe_to_job_alerts(text, text) to anon, authenticated;

create or replace function public.subscribe_to_job_alerts(p_email text, p_source text)
returns void language sql security invoker set search_path = ''
as $$ select jobs_hub_private.subscribe_to_job_alerts(p_email, p_source); $$;
revoke all on function public.subscribe_to_job_alerts(text, text) from public, anon, authenticated;
grant execute on function public.subscribe_to_job_alerts(text, text) to anon, authenticated;

-- Guard the public contact form against repeated requests from one address.
-- An advisory transaction lock prevents concurrent inserts for the same email.
-- This is a basic backstop; production anti-bot controls are still recommended.
create or replace function jobs_hub_private.limit_public_contact_messages()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'role') = 'anon' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lower(btrim(new.email)), 8127));
    if (select count(*) from public.contact_messages
        where lower(btrim(email)) = lower(btrim(new.email))
          and created_at >= now() - interval '15 minutes') >= 5 then
      raise exception 'Please try again later' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function jobs_hub_private.limit_public_contact_messages() from public, anon, authenticated;
drop trigger if exists phase1_contact_rate_limit on public.contact_messages;
create trigger phase1_contact_rate_limit before insert on public.contact_messages
  for each row execute function jobs_hub_private.limit_public_contact_messages();
create index if not exists contact_messages_email_time_idx
  on public.contact_messages ((lower(btrim(email))), created_at);

-- Record a single pending alert per job for owner review. Only the Edge
-- Function service role can write; an administrator can inspect state.
create table if not exists public.job_alert_dispatches (
  job_id text primary key,
  state text not null check (state in ('awaiting_approval','processing','completed','needs_review')),
  accepted_count integer not null default 0 check (accepted_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.job_alert_dispatches enable row level security;
revoke all on public.job_alert_dispatches from public, anon, authenticated;
grant select on public.job_alert_dispatches to authenticated;
grant select, insert, update, delete on public.job_alert_dispatches to service_role;
drop policy if exists dispatch_admin_read on public.job_alert_dispatches;
create policy dispatch_admin_read on public.job_alert_dispatches for select to authenticated
  using ((select public.is_jobs_admin()));

-- Storage: restrictive policies override even existing permissive policies,
-- while leaving every other bucket's behavior unchanged.
-- Job posters are intentionally public by URL, but listing and mutation are
-- administrator-only. Do not expose or modify other storage buckets.
drop policy if exists phase1_posters_admin on storage.objects;
drop policy if exists phase1_posters_select_guard on storage.objects;
drop policy if exists phase1_posters_insert_guard on storage.objects;
drop policy if exists phase1_posters_update_guard on storage.objects;
drop policy if exists phase1_posters_delete_guard on storage.objects;
create policy phase1_posters_admin on storage.objects for all to authenticated
  using (bucket_id = 'job-posters' and (select public.is_jobs_admin()))
  with check (bucket_id = 'job-posters' and (select public.is_jobs_admin()));
-- Separate anonymous restrictions from authenticated membership checks:
-- anon deliberately has no access to the admin_users table or helper.
drop policy if exists phase1_posters_anon_select_guard on storage.objects;
drop policy if exists phase1_posters_anon_insert_guard on storage.objects;
drop policy if exists phase1_posters_anon_update_guard on storage.objects;
drop policy if exists phase1_posters_anon_delete_guard on storage.objects;
create policy phase1_posters_anon_select_guard on storage.objects as restrictive for select to anon
  using (bucket_id <> 'job-posters');
create policy phase1_posters_anon_insert_guard on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'job-posters');
create policy phase1_posters_anon_update_guard on storage.objects as restrictive for update to anon
  using (bucket_id <> 'job-posters') with check (bucket_id <> 'job-posters');
create policy phase1_posters_anon_delete_guard on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'job-posters');
create policy phase1_posters_select_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'job-posters' or (select public.is_jobs_admin()));
create policy phase1_posters_insert_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'job-posters' or (select public.is_jobs_admin()));
create policy phase1_posters_update_guard on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'job-posters' or (select public.is_jobs_admin()))
  with check (bucket_id <> 'job-posters' or (select public.is_jobs_admin()));
create policy phase1_posters_delete_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'job-posters' or (select public.is_jobs_admin()));
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
  where id = 'job-posters';
-- Existing project has a privileged RLS event-trigger helper. Do not expose
-- it to Data API callers. Leave the event trigger itself configured.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='public' and p.proname='rls_auto_enable'
      and p.pronargs=0 and p.prorettype='event_trigger'::regtype) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
commit;
