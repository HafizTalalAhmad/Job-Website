-- Disposable database only; all synthetic fixtures rolled back.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}',true);
do $$
declare
  valid_id uuid := gen_random_uuid(); hidden_id uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Karachi')::date;
begin
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link)
  values(valid_id,'Verified fixture','Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/');
  perform set_config('phase4.valid_id',valid_id::text,true);
  perform set_config('phase4.hidden_id',hidden_id::text,true);
  -- Archived correction is allowed but malformed record stays hidden from public.
  insert into public.jobs_public(id,title,organization,location,city,category,industry,type,source,post_date,deadline,summary,description,apply_procedure,apply_link,is_archived)
  values(hidden_id,'test','Fixture employer','Islamabad','Islamabad','Finance','Finance','government','Official',today,today+5,'Fixture','Fixture','Fixture','https://njp.gov.pk/',true);
  begin
    update public.jobs_public set post_date=today+1 where id=valid_id;
    raise exception 'Admin bypassed publication guard';
  exception when raise_exception then
    if sqlerrm <> 'Publication requires complete current vacancy details and a trusted poster reference' then raise; end if;
  end;
  begin
    update public.jobs_public set poster_image='https://other.invalid/photo.png' where id=valid_id;
    raise exception 'Admin bypassed poster guard';
  exception when raise_exception then
    if sqlerrm <> 'Publication requires complete current vacancy details and a trusted poster reference' then raise; end if;
  end;
  begin
    update public.jobs_public set is_archived=false where id=hidden_id;
    raise exception 'Admin restored bad fixture';
  exception when raise_exception then
    if sqlerrm <> 'Publication requires complete current vacancy details and a trusted poster reference' then raise; end if;
  end;
  if not exists(select 1 from public.jobs_public where id=hidden_id) then raise exception 'Admin lost correction access'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  if not exists(select 1 from public.jobs_public where id=current_setting('phase4.valid_id')::uuid) then raise exception 'Valid job hidden'; end if;
  if exists(select 1 from public.jobs_public where id=current_setting('phase4.hidden_id')::uuid) or
     exists(select 1 from public.jobs_public_archived_view where id=current_setting('phase4.hidden_id')::uuid) then raise exception 'Invalid data visible anonymously'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002"}',true);
do $$ begin
  if exists(select 1 from public.jobs_public where id=current_setting('phase4.hidden_id')::uuid) then raise exception 'Ordinary signed-in user sees invalid job'; end if;
end $$;
reset role;
rollback;
select 'Publication integrity regression passed' as result;
