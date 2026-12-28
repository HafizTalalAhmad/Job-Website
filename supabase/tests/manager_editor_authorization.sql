-- Disposable CI database only; all changes rolled back.
begin;
do $$
declare a uuid; e uuid;
begin
  select user_id into a from public.admin_users limit 1;
  select u.id into e from auth.users u where not exists(select 1 from public.admin_users x where x.user_id=u.id) limit 1;
  if a is null or e is null then raise exception 'Need admin and nonadmin fixture'; end if;
  perform set_config('jobs_hub.manager_admin',a::text,true);
  perform set_config('jobs_hub.manager_editor',e::text,true);
  insert into public.job_editors(user_id,display_name,can_feature_jobs,can_archive_jobs,can_manage_all_jobs)
    values(e,'Manager fixture',false,false,false)
    on conflict(user_id) do update set can_feature_jobs=false,can_archive_jobs=false,can_manage_all_jobs=false;
  if has_column_privilege('anon','public.job_editors','can_manage_all_jobs','update') then raise exception 'Anonymous manager role grant'; end if;
end $$;
set local role authenticated;
do $$
declare
  actor uuid := current_setting('jobs_hub.manager_editor')::uuid;
  administrator uuid := current_setting('jobs_hub.manager_admin')::uuid;
  other_job uuid := gen_random_uuid();
  own_job uuid := gen_random_uuid();
  expired_job uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Karachi')::date;
  n integer;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',administrator)::text,true);
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_archived)
  values(other_job,'Manager fixture '||other_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',false),
  (expired_job,'Manager fixture '||expired_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today-6,today-1,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.job_editors set can_manage_all_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor self-granted manager permission'; end if;
  update public.jobs_public set summary='Unauthorized' where id=other_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Ordinary editor edited other job'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',administrator)::text,true);
  update public.job_editors set can_manage_all_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin grant failed'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.jobs_public set summary='Manager edited',is_featured=true where id=other_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager cannot edit and feature other job'; end if;
  update public.jobs_public set is_archived=true where id=other_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager cannot archive other job'; end if;
  begin
    update public.jobs_public set is_archived=false,summary='Forbidden combined changes' where id=other_job;
    raise exception 'Restore bypassed separate state-only check';
  exception when raise_exception then
    if sqlerrm<>'Restore jobs separately from other changes' then raise; end if;
  end;
  update public.jobs_public set summary='Archived correction' where id=other_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager cannot correct archived job'; end if;
  update public.jobs_public set is_archived=false where id=other_job;
  get diagnostics n=row_count;
  if n<>1 or not exists(select 1 from public.jobs_public where id=other_job and not is_archived and is_featured and summary='Archived correction') then raise exception 'Manager cannot restore other job'; end if;
  begin
    update public.jobs_public set is_archived=false where id=expired_job;
    raise exception 'Manager reopened expired job';
  exception when raise_exception then
    if sqlerrm<>'Enter a current posting date and application deadline' then raise; end if;
  end;
  update public.jobs_public set deadline=today+5 where id=expired_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager cannot repair archived deadline'; end if;
  update public.jobs_public set is_archived=false where id=expired_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager cannot restore corrected vacancy'; end if;
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_featured)
  values(own_job,'Manager fixture '||own_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true);
  delete from public.jobs_public where id in (own_job,other_job,expired_job);
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Manager deleted a job'; end if;
  update public.job_editors set can_feature_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Manager changed team permissions'; end if;
  if public.is_jobs_admin() or exists(select 1 from public.contact_messages) or exists(select 1 from public.subscribers) or exists(select 1 from public.job_alert_dispatches) then raise exception 'Manager gained private access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',administrator)::text,true);
  update public.job_editors set can_manage_all_jobs=false where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin cannot revoke manager access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.jobs_public set summary='Blocked after revoke' where id=other_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Revoked manager edited another job'; end if;
  update public.jobs_public set summary='Own edit after revoke' where id=own_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Manager revoke removed ordinary editor access'; end if;
end $$;
reset role;
rollback;
select 'All-job manager authorization checks passed' as result;
