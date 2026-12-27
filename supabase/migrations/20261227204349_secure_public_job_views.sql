alter view public.jobs_public_live_view set (security_invoker = true);
alter view public.jobs_public_archived_view set (security_invoker = true);
revoke all privileges on table public.jobs_public_live_view, public.jobs_public_archived_view from public, anon, authenticated;
grant select on table public.jobs_public_live_view, public.jobs_public_archived_view to anon, authenticated;
