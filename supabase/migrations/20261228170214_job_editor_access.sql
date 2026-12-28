-- Direct publishing by individually authorized editors; no public grants or
-- changes to the existing administrator allowlist.
create table public.job_editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  created_at timestamptz not null default now()
);
alter table public.job_editors enable row level security;
revoke all on public.job_editors from public, anon, authenticated;
grant select, insert, delete on public.job_editors to authenticated;
grant all on public.job_editors to service_role;
create policy job_editors_read on public.job_editors for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_jobs_admin()));
create policy job_editors_admin_grant on public.job_editors for insert to authenticated
  with check ((select public.is_jobs_admin()));
create policy job_editors_admin_revoke on public.job_editors for delete to authenticated
  using ((select public.is_jobs_admin()));

-- Attribution stays out of the publicly readable jobs table. Editors cannot
-- write or reassign these records, even if they call PostgREST directly.
create table public.job_editor_posts (
  job_id uuid primary key references public.jobs_public(id) on delete cascade,
  editor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index job_editor_posts_editor_id_idx on public.job_editor_posts(editor_id,job_id);
alter table public.job_editor_posts enable row level security;
revoke all on public.job_editor_posts from public, anon, authenticated;
grant select on public.job_editor_posts to authenticated;
grant all on public.job_editor_posts to service_role;
create policy job_editor_posts_read on public.job_editor_posts for select to authenticated
  using ((select public.is_jobs_admin()) or (editor_id = (select auth.uid()) and
    exists (select 1 from public.job_editors e where e.user_id = (select auth.uid()))));

create policy jobs_editor_insert on public.jobs_public for insert to authenticated
  with check (not is_archived and not is_featured and
    exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())));
create policy jobs_editor_update on public.jobs_public for update to authenticated
  using (not is_archived and
    exists (select 1 from public.job_editor_posts p where p.job_id = jobs_public.id and p.editor_id = (select auth.uid())) and
    exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())))
  with check (not is_archived and
    exists (select 1 from public.job_editor_posts p where p.job_id = jobs_public.id and p.editor_id = (select auth.uid())) and
    exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())));
-- No editor DELETE policy. The existing admin policies remain unchanged.

-- Editor posters are uploaded to a separate random-name prefix. Storage's
-- immutable owner_id identifies the uploader; no editor overwrite or delete.
create policy editors_upload_posters on storage.objects for insert to authenticated
  with check (bucket_id = 'job-posters' and owner_id = (select auth.uid())::text
    and name ~ '^editors/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
    and exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())));
alter policy phase1_posters_insert_guard on storage.objects
  with check (bucket_id <> 'job-posters' or (select public.is_jobs_admin())
    or (owner_id = (select auth.uid())::text
      and name ~ '^editors/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
      and exists (select 1 from public.job_editors e where e.user_id = (select auth.uid()))));
alter policy phase1_posters_select_guard on storage.objects
  using (bucket_id <> 'job-posters' or (select public.is_jobs_admin())
    or (owner_id = (select auth.uid())::text
      and name ~ '^editors/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
      and exists (select 1 from public.job_editors e where e.user_id = (select auth.uid()))));

create schema job_editor_private;
revoke all on schema job_editor_private from public, anon, authenticated;

-- Trigger validation is invoker-rights and never grants elevated privileges.
create function job_editor_private.validate_editor_job() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Karachi')::date;
  host text;
  duplicate_key text;
begin
  if current_user <> 'authenticated' or (select public.is_jobs_admin()) then return new; end if;
  if not exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())) then
    raise exception 'Job Editor access is required' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.is_archived or new.is_featured then raise exception 'Only administrators may archive or feature jobs'; end if;
    new.created_at := now();
  else
    if old.is_archived or new.id is distinct from old.id or new.created_at is distinct from old.created_at
      or new.is_archived is distinct from old.is_archived or new.is_featured is distinct from old.is_featured then
      raise exception 'Only administrators may archive, feature or change job identity';
    end if;
  end if;
  if new.post_date > today or new.deadline < today or new.deadline < new.post_date then
    raise exception 'Enter a current posting date and application deadline';
  end if;
  if lower(btrim(new.title)) in ('', 'abc','test','demo','sample','title job it','test job')
    or lower(btrim(new.organization)) in ('','abc','company abc','test','demo','sample')
    or exists (select 1 from unnest(array[new.city,new.province,new.location,new.country,new.category,new.industry,new.employment_type,new.source,new.summary,new.description,new.apply_procedure]) v where nullif(btrim(v),'') is null)
    or cardinality(new.job_positions) < 1
    or new.type not in ('government','private') then
    raise exception 'Complete the vacancy details using the verified employer notice';
  end if;
  host := lower(substring(new.apply_link from '^https?://([a-zA-Z0-9.-]+[.][a-zA-Z]{2,})(:[0-9]+)?([/?#]|$)'));
  if host is null or host ~ '(^|[.])(example[.](com|org|net)|invalid|localhost|test)$' or length(new.apply_link) > 2048 then
    raise exception 'Enter a valid original employer application URL';
  end if;

  -- On new or replaced posters require an actual upload belonging to this
  -- editor, not a reference to an arbitrary or another user's storage path.
  if tg_op = 'INSERT' or new.poster_path is distinct from old.poster_path or new.poster_image is distinct from old.poster_image then
    if coalesce(new.poster_path,'') = '' then
      if coalesce(new.poster_image,'') <> '' then raise exception 'Upload the poster from your device'; end if;
    elsif new.poster_path !~ '^editors/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
      or new.poster_image is distinct from ('https://cjrtfplzbrmfnopsucyg.supabase.co/storage/v1/object/public/job-posters/' || new.poster_path)
      or not exists (select 1 from storage.objects o where o.bucket_id='job-posters' and o.name=new.poster_path and o.owner_id=(select auth.uid())::text) then
      raise exception 'The poster does not belong to this editor';
    end if;
  end if;
  duplicate_key := lower(regexp_replace(btrim(new.title),'\s+',' ','g')) || '|' ||
    lower(regexp_replace(btrim(new.organization),'\s+',' ','g')) || '|' ||
    lower(regexp_replace(btrim(new.city),'\s+',' ','g')) || '|' || new.deadline::text;
  perform pg_advisory_xact_lock(hashtextextended(duplicate_key, 0));
  if exists (select 1 from public.jobs_public j where j.id <> new.id and not j.is_archived
    and lower(regexp_replace(btrim(j.title),'\s+',' ','g')) = lower(regexp_replace(btrim(new.title),'\s+',' ','g'))
    and lower(regexp_replace(btrim(j.organization),'\s+',' ','g')) = lower(regexp_replace(btrim(new.organization),'\s+',' ','g'))
    and lower(regexp_replace(btrim(j.city),'\s+',' ','g')) = lower(regexp_replace(btrim(new.city),'\s+',' ','g'))
    and j.deadline = new.deadline) then
      raise exception 'A vacancy with this title, employer, city and deadline already exists';
  end if;
  return new;
end $$;
revoke all on function job_editor_private.validate_editor_job() from public, anon, authenticated;
create trigger validate_editor_job before insert or update on public.jobs_public
  for each row execute function job_editor_private.validate_editor_job();

-- Only this non-exposed trigger can record the editor who inserted the row.
-- Its definer rights are restricted to the attribution write, not job changes.
create function job_editor_private.record_editor_job() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is not null and
    exists (select 1 from public.job_editors e where e.user_id = actor) and
    not exists (select 1 from public.admin_users a where a.user_id = actor) then
    insert into public.job_editor_posts(job_id, editor_id) values (new.id, actor);
  end if;
  return new;
end $$;
revoke all on function job_editor_private.record_editor_job() from public, anon, authenticated;
create trigger record_editor_job after insert on public.jobs_public
  for each row execute function job_editor_private.record_editor_job();
