-- Administrator-managed one-way archival of an editor's own jobs only.
-- All existing and future members default to no archival permission.
alter table public.job_editors add column can_archive_jobs boolean not null default false;
grant update (can_archive_jobs) on public.job_editors to authenticated;
-- Existing job_editors_admin_feature_access UPDATE RLS is admin-only and
-- covers this column grant too. Keep ownership and unarchived USING.
alter policy jobs_editor_update on public.jobs_public with check (
  exists (select 1 from public.job_editor_posts p where p.job_id=jobs_public.id and p.editor_id=(select auth.uid()))
  and exists (select 1 from public.job_editors e where e.user_id=(select auth.uid())
    and (not jobs_public.is_archived or e.can_archive_jobs))
);

create or replace function job_editor_private.validate_editor_job() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Karachi')::date;
  host text;
  duplicate_key text;
  may_feature boolean;
  may_archive boolean;
begin
  if current_user <> 'authenticated' or (select public.is_jobs_admin()) then return new; end if;
  if not exists (select 1 from public.job_editors e where e.user_id = (select auth.uid())) then
    raise exception 'Job Editor access is required' using errcode = '42501';
  end if;
  select e.can_feature_jobs,e.can_archive_jobs into may_feature,may_archive
    from public.job_editors e where e.user_id=(select auth.uid());
  -- Archiving is a separate, one-way operation; it can close an expired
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
    if old.is_archived or new.id is distinct from old.id or new.created_at is distinct from old.created_at
      or new.is_archived is distinct from old.is_archived
      or (new.is_featured is distinct from old.is_featured and not coalesce(may_feature,false)) then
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
