-- Disposable CI schema; synthetic data only. Mirrors production's app tables, role policies and storage metadata.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema storage;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create table auth.users(id uuid primary key);
create table storage.buckets(id text primary key, public boolean not null, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null,name text not null,owner_id text);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon,authenticated,service_role;
insert into storage.buckets values ('job-posters',true,null,null);
create table public.jobs_public (
"id" uuid not null default gen_random_uuid(),
"title" text not null,
"organization" text not null,
"location" text not null,
"city" text not null,
"province" text,
"country" text default 'In Pakistan'::text,
"category" text not null,
"industry" text not null,
"type" text not null,
"employment_type" text,
"source" text not null,
"post_date" date not null,
"deadline" date not null,
"summary" text not null,
"description" text not null,
"requirements" text[] not null default '{}'::text[],
"job_positions" text[] not null default '{}'::text[],
"apply_procedure" text not null,
"apply_link" text not null,
"keywords" text[] not null default '{}'::text[],
"poster_image" text,
"poster_path" text,
"is_archived" boolean not null default false,
"is_featured" boolean not null default false,
"created_at" timestamp with time zone not null default now(),
primary key ("id")
);
alter table public.jobs_public enable row level security;
 grant all on public.jobs_public to anon,authenticated,service_role;
create table public.contact_messages (
"id" uuid not null default gen_random_uuid(),
"full_name" text not null,
"email" text not null,
"subject" text not null,
"message" text not null,
"is_read" boolean not null default false,
"reply_status" text not null default 'pending'::text,
"created_at" timestamp with time zone not null default now(),
"updated_at" timestamp with time zone,
primary key ("id")
);
alter table public.contact_messages enable row level security;
 grant all on public.contact_messages to anon,authenticated,service_role;
create table public.subscribers (
"id" uuid not null default gen_random_uuid(),
"email" text not null unique,
"is_active" boolean not null default true,
"source" text not null default 'website'::text,
"created_at" timestamp with time zone not null default now(),
"updated_at" timestamp with time zone,
primary key ("id")
);
alter table public.subscribers enable row level security;
 grant all on public.subscribers to anon,authenticated,service_role;
create table public.admin_users (
"user_id" uuid not null,
"created_at" timestamp with time zone not null default now(),
primary key ("user_id")
);
alter table public.admin_users enable row level security;
 grant all on public.admin_users to anon,authenticated,service_role;
alter table public.admin_users add foreign key(user_id) references auth.users(id);
create view public.jobs_public_live_view as select * from public.jobs_public where not is_archived;
create view public.jobs_public_archived_view as select * from public.jobs_public where is_archived;
grant all on public.jobs_public_live_view,public.jobs_public_archived_view to anon,authenticated,service_role;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.admin_users(user_id) values ('00000000-0000-4000-8000-000000000001');
create policy "admins manage jobs" on "public"."jobs_public" as PERMISSIVE for ALL to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid())))) with check ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "public read jobs" on "public"."jobs_public" as PERMISSIVE for SELECT to "anon","authenticated" using (true);
create policy "admins delete contact messages" on "public"."contact_messages" as PERMISSIVE for DELETE to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "admins read contact messages" on "public"."contact_messages" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "admins update contact messages" on "public"."contact_messages" as PERMISSIVE for UPDATE to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid())))) with check ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "public insert contact messages" on "public"."contact_messages" as PERMISSIVE for INSERT to "anon","authenticated" with check (true);
create policy "admins delete subscribers" on "public"."subscribers" as PERMISSIVE for DELETE to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "admins read subscribers" on "public"."subscribers" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "admins update subscribers" on "public"."subscribers" as PERMISSIVE for UPDATE to "authenticated" using ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid())))) with check ((EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid()))));
create policy "public insert subscribers" on "public"."subscribers" as PERMISSIVE for INSERT to "anon","authenticated" with check (true);
create policy "admins can read admin_users" on "public"."admin_users" as PERMISSIVE for SELECT to "authenticated" using ((auth.uid() = user_id));
create policy "admins delete posters" on "storage"."objects" as PERMISSIVE for DELETE to "authenticated" using (((bucket_id = 'job-posters'::text) AND (EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid())))));
create policy "admins upload posters" on "storage"."objects" as PERMISSIVE for INSERT to "authenticated" with check (((bucket_id = 'job-posters'::text) AND (EXISTS ( SELECT 1
   FROM admin_users
  WHERE (admin_users.user_id = auth.uid())))));
create policy "public read posters" on "storage"."objects" as PERMISSIVE for SELECT to "anon","authenticated" using ((bucket_id = 'job-posters'::text));
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$ begin null; end $$;
grant execute on function public.rls_auto_enable() to anon,authenticated;
