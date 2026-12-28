-- Disposable database only: fixtures are rolled back.
begin;
do $$
declare a uuid; e uuid;
begin
  select user_id into a from public.admin_users limit 1;
  select u.id into e from auth.users u where not exists(select 1 from public.admin_users x where x.user_id=u.id) limit 1;
  if a is null or e is null then raise exception 'Need an admin and a non-admin identity'; end if;
  perform set_config('jobs_hub.archive_admin',a::text,true);
  perform set_config('jobs_hub.archive_editor',e::text,true);
  insert into public.job_editors(user_id,display_name,can_feature_jobs,can_archive_jobs)
    values(e,'Archive test fixture',true,false)
    on conflict(user_id) do update set can_feature_jobs=true,can_archive_jobs=false;
  if has_column_privilege('anon','public.job_editors','can_archive_jobs','update') then raise exception 'Anonymous archive role management'; end if;
end $$;
set local role authenticated;
do $$
declare
  actor uuid := current_setting('jobs_hub.archive_editor')::uuid;
  administrator uuid := current_setting('jobs_hub.archive_admin')::uuid;
  own_job uuid := gen_random_uuid();
  second_job uuid := gen_random_uuid();
  other_job uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Karachi')::date;
  n integer;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.job_editors set can_archive_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor self-granted archive permission'; end if;
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_featured)
  values(own_job,'Archive fixture '||own_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true),
  (second_job,'Archive fixture '||second_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',false);
  begin
    update public.jobs_public set is_archived=true where id=own_job;
    raise exception 'Ordinary editor archived own job';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',administrator)::text,true);
  update public.job_editors set can_archive_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin could not grant archive permission'; end if;
  insert into public.jobs_public(id,title,organization,location,city,category,industry,type,source,post_date,deadline,summary,description,apply_procedure,apply_link)
  values(other_job,'Admin archive fixture '||other_job,'Fixture employer','Islamabad','Islamabad','Finance','Finance','government','Official',today,today+5,'Fixture','Fixture','Fixture','https://njp.gov.pk/');
  -- Expired postings can be archived without bypassing normal edit checks.
  update public.jobs_public set post_date=today-5,deadline=today-1 where id=own_job;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  begin
    update public.jobs_public set is_archived=true,summary='Unauthorized content change' where id=own_job;
    raise exception 'Archive allowed combined content manipulation';
  exception when raise_exception then
    if sqlerrm<>'Archive jobs separately from other changes' then raise; end if;
  end;
  update public.jobs_public set is_archived=true where id=other_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor archived another user job'; end if;
  begin
    insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_archived)
    values(gen_random_uuid(),'Archived insert fixture','Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true);
    raise exception 'Editor inserted pre-archived vacancy';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive or feature jobs' then raise; end if;
  end;
  update public.jobs_public set is_archived=true where id=own_job;
  get diagnostics n=row_count;
  if n<>1 or not exists(select 1 from public.jobs_public where id=own_job and is_archived and is_featured and summary='Fixture') then raise exception 'Archive missing or other fields changed'; end if;
  update public.jobs_public set is_archived=false where id=own_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor restored archived job'; end if;
  update public.jobs_public set summary='Blocked' where id=own_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor modified archived job'; end if;
  delete from public.jobs_public where id=own_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor deleted archived job'; end if;
  if public.is_jobs_admin() or exists(select 1 from public.contact_messages) or exists(select 1 from public.subscribers) or exists(select 1 from public.job_alert_dispatches) then raise exception 'Editor gained private access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',administrator)::text,true);
  update public.job_editors set can_archive_jobs=false where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin could not revoke archive permission'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  begin
    update public.jobs_public set is_archived=true where id=second_job;
    raise exception 'Revoked archive privilege remained active';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  update public.jobs_public set is_featured=true where id=second_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Revoking archive access removed featured access'; end if;
end $$;
reset role;
rollback;
select 'Archive editor authorization checks passed' as result;
