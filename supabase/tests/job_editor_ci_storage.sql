-- Disposable CI fixture ONLY: tests modeled Storage metadata policies.
-- Never run direct Storage metadata writes against a production bucket.
begin;
insert into public.job_editors(user_id,display_name)
  values('00000000-0000-4000-8000-000000000002','Disposable editor');
insert into storage.objects(bucket_id,name,owner_id)
  values('job-posters','posters/admin.png','00000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002"}',true);
do $$
declare n integer; id uuid:=gen_random_uuid(); today date:=(now() at time zone 'Asia/Karachi')::date;
  poster text:='editors/11111111-1111-4111-8111-111111111111.png';
begin
  insert into storage.objects(bucket_id,name,owner_id) values('job-posters',poster,auth.uid()::text);
  if (select count(*) from storage.objects where bucket_id='job-posters') <> 1 then raise exception 'Editor may list other posters or cannot read own'; end if;
  begin
    insert into storage.objects(bucket_id,name,owner_id) values('job-posters','posters/forbidden.png',auth.uid()::text);
    raise exception 'Editor uploaded outside permitted prefix';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects(bucket_id,name,owner_id) values('job-posters','editors/22222222-2222-4222-8222-222222222222.png','00000000-0000-4000-8000-000000000001');
    raise exception 'Editor spoofed storage owner';
  exception when insufficient_privilege then null; end;
  insert into public.jobs_public(id,title,organization,location,city,province,country,category,industry,type,employment_type,source,post_date,deadline,summary,description,job_positions,apply_procedure,apply_link,poster_path,poster_image)
    values(id,'Poster fixture '||id,'Fixture employer','Islamabad','Islamabad','Islamabad','In Pakistan','Finance','Finance','government','Full Time','Official',today,today+5,'Fixture','Fixture',array['Engineer'],'Fixture','https://njp.gov.pk/',poster,'https://cjrtfplzbrmfnopsucyg.supabase.co/storage/v1/object/public/job-posters/'||poster);
  update storage.objects set name='editors/33333333-3333-4333-8333-333333333333.png' where name=poster;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor overwrote storage metadata'; end if;
  delete from storage.objects where name=poster;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Editor deleted poster storage metadata'; end if;
end $$;
reset role;
rollback;
