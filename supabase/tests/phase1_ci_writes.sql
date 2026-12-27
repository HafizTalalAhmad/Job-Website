-- Disposable database only: validate public form writes, deduplication, and access denial.
begin;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select public.subscribe_to_job_alerts(' Test@Example.invalid ','website');
select public.subscribe_to_job_alerts('test@example.invalid','footer');
insert into public.contact_messages(full_name,email,subject,message) values ('Synthetic Test','test@example.invalid','Test','Test message');
do $$ begin
  begin
    insert into public.contact_messages(full_name,email,subject,message,is_read) values ('Synthetic Test','test@example.invalid','Test','Test',true);
    raise exception 'Anon wrote protected column';
  exception when insufficient_privilege then null; end;
  begin
    perform email from public.subscribers;
    raise exception 'Anon read private table';
  exception when insufficient_privilege then null; end;
  begin
    perform public.subscribe_to_job_alerts('not-an-email','website');
    raise exception 'Invalid address accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid subscription' then raise; end if;
  end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002","app_metadata":{"jobs_admin":true}}',true);
do $$ begin
  if exists(select 1 from public.subscribers) or exists(select 1 from public.contact_messages) then raise exception 'Unauthorized private read'; end if;
  begin
    insert into storage.objects(bucket_id,name) values ('job-posters','unauthorized.png');
    raise exception 'Unauthorized storage upload';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}',true);
do $$ begin
  if (select count(*) from public.subscribers where email='test@example.invalid') <> 1 or (select count(*) from public.contact_messages) <> 1 then raise exception 'Public forms or admin reads failed'; end if;
  insert into storage.objects(bucket_id,name) values ('job-posters','synthetic.png');
  if (select count(*) from storage.objects where name='synthetic.png') <> 1 then raise exception 'Admin poster read failed'; end if;
  delete from storage.objects where name='synthetic.png';
  update public.contact_messages set is_read=true;
  delete from public.contact_messages;
  delete from public.subscribers;
end $$;
reset role;
rollback;
