-- Restricted job manager: manage every job but never delete or administer users.
-- Existing editor feature/archive permissions remain separately assignable.
alter table public.job_editors add column can_manage_all_jobs boolean not null default false;
grant update (can_manage_all_jobs) on public.job_editors to authenticated;
-- The existing admin-only UPDATE membership policy governs this column.
create policy jobs_manager_update on public.jobs_public for update to authenticated
  using (exists (select 1 from public.job_editors e where e.user_id=(select auth.uid()) and e.can_manage_all_jobs))
  with check (exists (select 1 from public.job_editors e where e.user_id=(select auth.uid()) and e.can_manage_all_jobs));
alter policy jobs_editor_insert on public.jobs_public with check (
  not is_archived and exists (
    select 1 from public.job_editors e
    where e.user_id=(select auth.uid()) and (not jobs_public.is_featured or e.can_feature_jobs or e.can_manage_all_jobs)
  )
);
-- No extra DELETE, private data, team management, or storage cleanup grants.

create or replace function job_editor_private.validate_editor_job() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Karachi')::date;
  host text;
  duplicate_key text;
  may_feature boolean;
  may_archive boolean;
  may_manage boolean;
begin
  if current_user <> 'authenticated' or (select public.is_jobs_admin()) then return new; end if;
  if not exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())) then
    raise exception 'Job Editor access is required' using errcode = '42501';
  end if;
  select (e.can_feature_jobs or e.can_manage_all_jobs),(e.can_archive_jobs or e.can_manage_all_jobs),e.can_manage_all_jobs into may_feature,may_archive,may_manage
    from public.job_editors e where e.user_id=(select auth.uid());
  -- Archiving is a separate operation; it can close an expired
  -- vacancy, but may not modify any other field or reactivate a posting.
  if tg_op = 'UPDATE' and not old.is_archived and new.is_archived and coalesce(may_archive,false) then
    if (to_jsonb(new) - 'is_archived') is distinct from (to_jsonb(old) - 'is_archived') then
      raise exception 'Archive jobs separately from other changes';
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.is_archived or (new.is_featured and not coalesce(may_feature,false)) then raise exception 'Only administrators may archive or feature jobs'; end if;
    new.created_at := now();
  else
    if (old.is_archived and not coalesce(may_manage,false)) or new.id is distinct from old.id or new.created_at is distinct from old.created_at
      or (new.is_archived is distinct from old.is_archived and not coalesce(may_manage,false))
      or (new.is_featured is distinct from old.is_featured and not coalesce(may_feature,false)) then
      raise exception 'Only administrators may archive, feature or change job identity';
    end if;
  end if;
  -- Restoring requires an explicit state-only operation, and then the full
  -- publication quality and duplicate checks below. Closed jobs cannot reopen.
  if tg_op = 'UPDATE' and old.is_archived and not new.is_archived then
    if not coalesce(may_manage,false) or
       (to_jsonb(new) - 'is_archived') is distinct from (to_jsonb(old) - 'is_archived') then
      raise exception 'Restore jobs separately from other changes';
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
