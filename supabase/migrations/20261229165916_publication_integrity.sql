-- No row changes. Existing RLS write permissions, editor attribution and archive
-- scheduler are retained. Valid historical notices remain publicly readable.
create schema publication_private;
revoke all on schema publication_private from public;
grant usage on schema publication_private to anon, authenticated, service_role;

create function publication_private.valid_notice(j public.jobs_public)
returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce(
    lower(regexp_replace(btrim(j.title),'\s+',' ','g')) not in ('','abc','test','demo','sample','title job it','test job')
    and lower(regexp_replace(btrim(j.organization),'\s+',' ','g')) not in ('','abc','company abc','test','demo','sample')
    and j.post_date <= (now() at time zone 'Asia/Karachi')::date
    and j.deadline >= j.post_date
    and j.type in ('government','private')
    and not exists(select 1 from unnest(array[j.city,j.province,j.location,j.country,j.category,j.industry,j.employment_type,j.source,j.summary,j.description,j.apply_procedure]) v where nullif(btrim(v),'') is null)
    and exists(select 1 from unnest(j.job_positions) p where nullif(btrim(p),'') is not null)
    and length(j.apply_link) <= 2048
    and lower(substring(j.apply_link from '^https?://([a-zA-Z0-9.-]+[.][a-zA-Z]{2,})(:[0-9]+)?([/?#]|$)')) !~ '(^|[.])(example[.](com|org|net)|invalid|localhost|test)$'
    and ( (coalesce(j.poster_path,'') = '' and coalesce(j.poster_image,'') = '')
      or (j.poster_path ~ '^(posters|editors)/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
        and j.poster_image = 'https://cjrtfplzbrmfnopsucyg.supabase.co/storage/v1/object/public/job-posters/' || j.poster_path) ), false)
$$;
revoke all on function publication_private.valid_notice(public.jobs_public) from public;
grant execute on function publication_private.valid_notice(public.jobs_public) to anon, authenticated, service_role;

-- Split anonymous and authenticated reads: privileged users can correct bad
-- records, anonymous and other signed-in users cannot retrieve them.
drop policy jobs_public_read on public.jobs_public;
create policy jobs_public_read on public.jobs_public for select to anon, authenticated
using (publication_private.valid_notice(jobs_public));
create policy jobs_staff_review_read on public.jobs_public for select to authenticated
using ((select public.is_jobs_admin()) or exists (
  select 1 from public.job_editors e where e.user_id = (select auth.uid())
));

create function publication_private.guard_publication() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Karachi')::date;
  duplicate_key text;
begin
  -- Never block archival, historical correction or the archive scheduler.
  -- The public read policy still suppresses invalid archived notices.
  if new.is_archived then return new; end if;
  if not publication_private.valid_notice(new) or new.deadline < today then
    raise exception 'Publication requires complete current vacancy details and a trusted poster reference';
  end if;
  if tg_op = 'INSERT' or new.poster_path is distinct from old.poster_path or new.poster_image is distinct from old.poster_image then
    if coalesce(new.poster_path,'') <> '' and not exists (
      select 1 from storage.objects o where o.bucket_id='job-posters' and o.name=new.poster_path
    ) then raise exception 'The referenced vacancy poster does not exist'; end if;
  end if;
  duplicate_key := lower(regexp_replace(btrim(new.title),'\s+',' ','g')) || '|' ||
    lower(regexp_replace(btrim(new.organization),'\s+',' ','g')) || '|' ||
    lower(regexp_replace(btrim(new.city),'\s+',' ','g')) || '|' || new.deadline::text;
  perform pg_advisory_xact_lock(hashtextextended(duplicate_key,0));
  if exists(select 1 from public.jobs_public j where j.id <> new.id and not j.is_archived
    and lower(regexp_replace(btrim(j.title),'\s+',' ','g')) = lower(regexp_replace(btrim(new.title),'\s+',' ','g'))
    and lower(regexp_replace(btrim(j.organization),'\s+',' ','g')) = lower(regexp_replace(btrim(new.organization),'\s+',' ','g'))
    and lower(regexp_replace(btrim(j.city),'\s+',' ','g')) = lower(regexp_replace(btrim(new.city),'\s+',' ','g'))
    and j.deadline = new.deadline) then
    raise exception 'A vacancy with this title, employer, city and deadline already exists';
  end if;
  return new;
end $$;
revoke all on function publication_private.guard_publication() from public, anon, authenticated;
-- Existing editor checks execute first; this common guard also covers admin/API writes.
create trigger zz_guard_publication before insert or update on public.jobs_public
for each row execute function publication_private.guard_publication();

-- Keep the public live view genuinely live; preserve invoker and read-only grants.
create or replace view public.jobs_public_live_view with (security_invoker=true) as
select * from public.jobs_public where not is_archived
  and deadline >= (now() at time zone 'Asia/Karachi')::date
  and publication_private.valid_notice(jobs_public);
