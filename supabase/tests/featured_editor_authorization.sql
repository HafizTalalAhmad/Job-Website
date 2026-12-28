-- Transaction-scoped authorization checks; never persist test roles or jobs.
begin;
do $$
declare a uuid; e uuid;
begin
  select user_id into a from public.admin_users limit 1;
  select u.id into e from auth.users u where not exists(select 1 from public.admin_users x where x.user_id=u.id) limit 1;
  if a is null or e is null then raise exception 'Need an admin and a non-admin auth identity'; end if;
  perform set_config('jobs_hub.feature_admin', a::text,true);
  perform set_config('jobs_hub.feature_editor', e::text,true);
  insert into public.job_editors(user_id,display_name,can_feature_jobs) values(e,'Feature test fixture',false)
  on conflict(user_id) do update set can_feature_jobs=false;
  if has_column_privilege('anon','public.job_editors','can_feature_jobs','update')
     or has_column_privilege('authenticated','public.job_editors','user_id','update')
     or has_column_privilege('authenticated','public.job_editors','display_name','update') then
    raise exception 'Unexpected membership update grants';
  end if;
end $$;
set local role authenticated;
do $$
declare
  actor uuid := current_setting('jobs_hub.feature_editor')::uuid;
  owner uuid := current_setting('jobs_hub.feature_admin')::uuid;
  own_job uuid := gen_random_uuid();
  other_job uuid := gen_random_uuid();
  second_job uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Karachi')::date;
  n integer;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.job_editors set can_feature_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor granted own featured access'; end if;

  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link)
  values(own_job,'Feature fixture '||own_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/');
  begin
    update public.jobs_public set is_featured=true where id=own_job;
    raise exception 'Regular editor featured own job';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  begin
    insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_featured)
    values(second_job,'Feature fixture '||second_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true);
    raise exception 'Regular editor published featured job';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive or feature jobs' then raise; end if;
  end;

  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',owner)::text,true);
  update public.job_editors set can_feature_jobs=true where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin could not grant featured access'; end if;
  insert into public.jobs_public(id,title,organization,location,city,category,industry,type,source,post_date,deadline,summary,description,apply_procedure,apply_link)
  values(other_job,'Admin feature fixture '||other_job,'Fixture employer','Islamabad','Islamabad','Finance','Finance','government','Official',today,today+5,'Fixture','Fixture','Fixture','https://njp.gov.pk/');

  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  update public.jobs_public set is_featured=true where id=own_job;
  get diagnostics n=row_count;
  if n<>1 or not exists(select 1 from public.jobs_public where id=own_job and is_featured) then raise exception 'Featured editor cannot feature own job'; end if;
  update public.jobs_public set is_featured=false where id=own_job;
  get diagnostics n=row_count;
  if n<>1 or exists(select 1 from public.jobs_public where id=own_job and is_featured) then raise exception 'Featured editor cannot unfeature own job'; end if;
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,is_featured)
  values(second_job,'Feature fixture '||second_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',true);
  if not exists(select 1 from public.jobs_public where id=second_job and is_featured) then raise exception 'Featured editor cannot publish featured job'; end if;
  update public.jobs_public set is_featured=true where id=other_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor featured someone else''s job'; end if;
  delete from public.jobs_public where id=second_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Featured editor deleted a job'; end if;
  begin
    update public.jobs_public set is_archived=true where id=second_job;
    raise exception 'Featured editor archived a job';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  if public.is_jobs_admin() or exists(select 1 from public.contact_messages) or exists(select 1 from public.subscribers) then raise exception 'Featured editor gained private-data access'; end if;

  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',owner)::text,true);
  update public.job_editors set can_feature_jobs=false where user_id=actor;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin could not revoke featured access'; end if;

  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  begin
    update public.jobs_public set is_featured=false where id=second_job;
    raise exception 'Revoked featured permission remained active';
  exception when raise_exception then
    if sqlerrm<>'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  update public.jobs_public set summary='Regular edit after feature revocation' where id=second_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Revoking featured access also removed ordinary editorial access'; end if;
end $$;
reset role;
rollback;
select 'Featured editor access tests passed; all fixture writes rolled back' as result;
