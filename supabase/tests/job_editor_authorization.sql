-- Run as the project owner with an existing admin and non-admin auth user.
-- All membership and vacancy fixtures are transaction-local and rolled back.
begin;
do $$
declare admin_id uuid; fixture_editor_id uuid;
begin
  select a.user_id into admin_id from public.admin_users a limit 1;
  select u.id into fixture_editor_id from auth.users u where not exists
    (select 1 from public.admin_users a where a.user_id=u.id)
    and not exists (select 1 from public.job_editors e where e.user_id=u.id) limit 1;
  if admin_id is null or fixture_editor_id is null then
    raise exception 'Need one admin and one unassigned test identity';
  end if;
  perform set_config('jobs_hub.test_admin',admin_id::text,true);
  perform set_config('jobs_hub.test_editor',fixture_editor_id::text,true);
  perform set_config('jobs_hub.test_admin_job',gen_random_uuid()::text,true);
  perform set_config('jobs_hub.test_editor_job',gen_random_uuid()::text,true);
  if has_table_privilege('anon','public.job_editors','select,insert,update,delete') or
     has_table_privilege('anon','public.job_editor_posts','select,insert,update,delete') or
     has_table_privilege('authenticated','public.job_editor_posts','insert,update,delete') or
     has_schema_privilege('authenticated','job_editor_private','usage') then
    raise exception 'Unexpected role or attribution table grants';
  end if;
end $$;

set local role authenticated;
do $$
declare n integer; today date := (now() at time zone 'Asia/Karachi')::date;
  fixture_editor_id uuid := current_setting('jobs_hub.test_editor')::uuid;
  admin_id uuid := current_setting('jobs_hub.test_admin')::uuid;
  editor_job uuid := current_setting('jobs_hub.test_editor_job')::uuid;
  admin_job uuid := current_setting('jobs_hub.test_admin_job')::uuid;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',fixture_editor_id)::text,true);
  if exists(select 1 from public.job_editors) then raise exception 'Unassigned user sees editor membership'; end if;
  begin
    insert into public.job_editors(user_id,display_name) values(fixture_editor_id,'Transaction fixture');
    raise exception 'Unassigned user granted self editor access';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.jobs_public(id,title,organization,location,city,category,industry,type,source,post_date,deadline,summary,description,apply_procedure,apply_link)
       values(editor_job,'Transaction fixture','Fixture employer','Islamabad','Islamabad','Finance','Finance','government','Official',today,today+5,'Fixture','Fixture','Fixture','https://njp.gov.pk/');
    raise exception 'Unassigned user published a job';
  exception when insufficient_privilege then null; end;
  
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',admin_id)::text,true);
  insert into public.job_editors(user_id,display_name) values(fixture_editor_id,'Transaction fixture');
  insert into public.jobs_public(id,title,organization,location,city,category,industry,type,source,post_date,deadline,summary,description,apply_procedure,apply_link)
    values(admin_job,'Admin fixture '||admin_job,'Fixture employer','Islamabad','Islamabad','Finance','Finance','government','Official',today,today+5,'Fixture','Fixture','Fixture','https://njp.gov.pk/');
  if not exists (select 1 from public.job_editors where user_id=fixture_editor_id) then raise exception 'Administrator cannot manage team'; end if;

  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',fixture_editor_id)::text,true);
  if public.is_jobs_admin() or exists(select 1 from public.contact_messages) or exists(select 1 from public.subscribers) or exists(select 1 from public.job_alert_dispatches) then
    raise exception 'Editor bypassed administrator privacy restrictions';
  end if;
  if (select count(*) from public.job_editors) <> 1 then raise exception 'Editor membership not isolated'; end if;
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link)
    values(editor_job,'Editor fixture '||editor_job,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/');
  if not exists(select 1 from public.job_editor_posts p where p.job_id=editor_job and p.editor_id=fixture_editor_id) then raise exception 'Attribution was not recorded'; end if;
  update public.jobs_public set summary='Edited fixture' where id=editor_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Editor cannot edit own job'; end if;
  update public.jobs_public set summary='Blocked' where id=admin_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor edited another job'; end if;
  delete from public.jobs_public where id=editor_job;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor deleted own job'; end if;
  delete from public.job_editors where user_id=fixture_editor_id;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor managed team access'; end if;
  begin
    update public.jobs_public set is_featured=true where id=editor_job;
    raise exception 'Editor featured own job';
  exception when raise_exception then
    if sqlerrm <> 'Only administrators may archive, feature or change job identity' then raise; end if;
  end;
  begin
    update public.jobs_public set apply_link='https://example.com/' where id=editor_job;
    raise exception 'Editor published placeholder URL';
  exception when raise_exception then
    if sqlerrm <> 'Enter a valid original employer application URL' then raise; end if;
  end;
  begin
    update public.jobs_public set poster_path='editors/00000000-0000-0000-0000-000000000000.png',
      poster_image='https://cjrtfplzbrmfnopsucyg.supabase.co/storage/v1/object/public/job-posters/editors/00000000-0000-0000-0000-000000000000.png' where id=editor_job;
    raise exception 'Editor attached a nonexistent poster';
  exception when raise_exception then
    if sqlerrm <> 'The poster does not belong to this editor' then raise; end if;
  end;
  
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',admin_id)::text,true);
  delete from public.job_editors where user_id=fixture_editor_id;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Administrator could not revoke access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',fixture_editor_id)::text,true);
  update public.jobs_public set summary='Blocked after revocation' where id=editor_job;
  get diagnostics n=row_count;
  if n<>0 or exists(select 1 from public.job_editor_posts) then raise exception 'Revoked editor retained access'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',admin_id)::text,true);
  update public.jobs_public set is_archived=true where id=editor_job;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Admin lost job control'; end if;
  delete from public.jobs_public where id in (admin_job, editor_job);
  get diagnostics n=row_count;
  if n<>2 then raise exception 'Administrator lost job deletion'; end if;
end $$;
reset role;
rollback;
select 'Job Editor authorization tests passed; all test writes rolled back' as result;
