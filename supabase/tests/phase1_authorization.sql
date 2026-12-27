-- Read-only authorization smoke tests. Run only on a disposable staging
-- Supabase project after both migrations and a trusted test admin exist.
-- Perform the synthetic contact/subscription/upload write tests separately
-- using the checklist in docs/phase-1-rollout.md.
begin read only;

do $$
begin
  if not exists (select 1 from public.admin_users a join auth.users u on u.id = a.user_id) then
    raise exception 'Staging must have an authorized test administrator';
  end if;
  if has_table_privilege('anon', 'public.jobs_public', 'insert')
     or has_table_privilege('anon', 'public.jobs_public', 'update')
     or has_table_privilege('anon', 'public.jobs_public', 'delete')
     or has_table_privilege('anon', 'public.contact_messages', 'select')
     or has_table_privilege('anon', 'public.subscribers', 'select')
     or has_table_privilege('anon', 'public.admin_users', 'select')
     or has_table_privilege('authenticated', 'public.admin_users', 'insert')
     or has_table_privilege('authenticated', 'public.admin_users', 'update')
     or has_table_privilege('authenticated', 'public.admin_users', 'delete')
     or has_column_privilege('anon', 'public.contact_messages', 'is_read', 'insert')
     or has_function_privilege('anon', 'public.is_jobs_admin()', 'execute') then
    raise exception 'Unexpected client permissions';
  end if;
  if not has_column_privilege('anon', 'public.contact_messages', 'email', 'insert')
     or not has_function_privilege('anon', 'public.subscribe_to_job_alerts(text,text)', 'execute')
     or not has_column_privilege('authenticated', 'public.admin_users', 'user_id', 'select') then
    raise exception 'Expected public form or administrator self-read permission is missing';
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('jobs_public_live_view','jobs_public_archived_view')
      and (not coalesce('security_invoker=true'=any(c.reloptions),false)
        or has_table_privilege('anon',c.oid,'insert,update,delete')
        or has_table_privilege('authenticated',c.oid,'insert,update,delete'))
  ) then
    raise exception 'Public job view can bypass its underlying policy or has write privileges';
  end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='v' and c.relname in ('jobs_public_live_view','jobs_public_archived_view')) <> 2 then
    raise exception 'Expected public job views missing';
  end if;
  -- Seed only a transaction-local claim for testing; do not create or modify
  -- any authentication account or emit its identifier.
  perform set_config('jobs_hub.test_admin_id', (
    select a.user_id::text from public.admin_users a join auth.users u on u.id=a.user_id limit 1
  ), true);
end $$;

set local role anon;
do $$
begin
  perform count(*) from public.jobs_public_live_view;
  perform count(*) from public.jobs_public_archived_view;
end $$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('role','authenticated','sub',gen_random_uuid(),
      'app_metadata',jsonb_build_object('jobs_admin',true),
      'user_metadata',jsonb_build_object('jobs_admin',true))::text,true);
  if public.is_jobs_admin() or exists(select user_id from public.admin_users)
     or exists(select 1 from public.contact_messages)
     or exists(select 1 from public.subscribers) then
    raise exception 'Ordinary user bypassed allowlist or private table RLS';
  end if;
  perform set_config('request.jwt.claims',
    jsonb_build_object('role','authenticated','sub',current_setting('jobs_hub.test_admin_id'))::text,true);
  if not public.is_jobs_admin() or (select count(user_id) from public.admin_users) <> 1 then
    raise exception 'Trusted administrator lost allowlist access';
  end if;
end $$;
reset role;
rollback;
