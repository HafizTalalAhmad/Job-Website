# Pakistan Jobs Hub

Pakistan Jobs Hub is a responsive job portal for discovering government and private job opportunities across Pakistan. It provides searchable listings, organization and taxonomy pages, job posters, archives, blog content, and a protected admin area for managing jobs and subscribers.

## Features

- Government, private, and all-job listings
- Search and filters for location, profession, industry, organization, newspaper, category, and posting date
- Job detail pages with requirements, application procedure, and related jobs
- Department pages and newspaper/date/location taxonomy directories
- Monthly archives and featured-job sections
- Job poster uploads and detailed job posting forms
- Supabase-backed public jobs, contact messages, and subscribers
- Supabase Auth for administrator sign-in
- Email alerts and automatic archive Edge Functions
- Dark and light themes, bookmarks, and browser-local fallback mode

## Technology

- React 18
- React Router 6
- Vite 5
- Vanilla CSS
- Supabase (PostgreSQL, Auth, Storage, and Edge Functions)

## Getting Started

Requirements:

- Node.js 18 or newer
- npm
- A Supabase project for shared production data

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

To create a production build:

```bash
npm run build
npm run preview
```

## Environment Variables

Create `.env` from `.env.example`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_PUBLIC_KEY
VITE_SUPABASE_POSTER_BUCKET=job-posters
VITE_ADMIN_PASSCODE=A_STRONG_LOCAL_DEVELOPMENT_PASSCODE
```

Never put a Supabase service-role key or other secret in `VITE_*` variables. Vite exposes these values in the browser. `VITE_ADMIN_PASSCODE` is only a local fallback; use Supabase Auth for production administration.

If Supabase is not configured, the app stores jobs, contact messages, and subscribers in browser local storage.

## Supabase Setup

### 1. Create the database tables

Create these tables in the Supabase SQL Editor:

```sql
create table if not exists public.jobs_public (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organization text not null,
  location text not null,
  city text not null,
  province text,
  country text default 'In Pakistan',
  category text not null,
  industry text not null,
  type text not null,
  employment_type text,
  source text not null,
  post_date date not null,
  deadline date not null,
  summary text not null,
  description text not null,
  requirements text[] not null default '{}',
  job_positions text[] not null default '{}',
  apply_procedure text not null,
  apply_link text not null,
  keywords text[] not null default '{}',
  poster_image text,
  poster_path text,
  is_archived boolean not null default false,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  subject text not null,
  message text not null,
  is_read boolean not null default false,
  reply_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  is_active boolean not null default true,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.jobs_public enable row level security;
alter table public.contact_messages enable row level security;
alter table public.subscribers enable row level security;
alter table public.admin_users enable row level security;
```

### 2. Configure RLS policies

The public site should be able to read jobs and submit contact messages and subscriptions. Only authenticated users listed in `admin_users` should manage jobs and private records.

```sql
create policy "public read jobs"
on public.jobs_public for select
to anon, authenticated
using (true);

create policy "admins manage jobs"
on public.jobs_public for all
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()))
with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "public insert contact messages"
on public.contact_messages for insert
to anon, authenticated
with check (true);

create policy "admins read contact messages"
on public.contact_messages for select
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "admins update contact messages"
on public.contact_messages for update
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()))
with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "admins delete contact messages"
on public.contact_messages for delete
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "public insert subscribers"
on public.subscribers for insert
to anon, authenticated
with check (true);

create policy "admins read subscribers"
on public.subscribers for select
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "admins update subscribers"
on public.subscribers for update
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()))
with check (exists (select 1 from public.admin_users where user_id = auth.uid()));

create policy "admins delete subscribers"
on public.subscribers for delete
to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()));
```

### 3. Create the poster bucket

In Supabase Storage, create a public bucket named `job-posters`, or run:

```sql
insert into storage.buckets (id, name, public)
values ('job-posters', 'job-posters', true)
on conflict (id) do nothing;

create policy "admins upload posters"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'job-posters'
  and exists (select 1 from public.admin_users where user_id = auth.uid())
);

create policy "public read posters"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'job-posters');

create policy "admins delete posters"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'job-posters'
  and exists (select 1 from public.admin_users where user_id = auth.uid())
);
```

### 4. Create an administrator

1. Create an email/password user in **Supabase Auth**.
2. Copy the user's UUID.
3. Add it to `admin_users`:

```sql
insert into public.admin_users (user_id)
values ('YOUR_AUTH_USER_UUID');
```

Visit `/#/admin` to sign in.

## Edge Functions

The repository includes two Supabase Edge Functions:

- `send-job-alert` sends job notifications to active subscribers.
- `auto-archive-jobs` archives jobs 30 days after their deadline.

Required server-side secrets:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
RESEND_API_KEY
RESEND_FROM_EMAIL
```

Deploy and configure them with the Supabase CLI:

```bash
npm install --global supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF

supabase functions deploy send-job-alert
supabase functions deploy auto-archive-jobs

supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
supabase secrets set RESEND_API_KEY=YOUR_RESEND_API_KEY
supabase secrets set RESEND_FROM_EMAIL=alerts@yourdomain.com
```

The service-role key must remain on the server and must never be added to a Vite environment variable.

Schedule `auto-archive-jobs` in the Supabase Dashboard. A daily cron of `0 2 * * *` runs it at 2:00 AM UTC.

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create the production build in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run deploy` | Deploy `dist/` to GitHub Pages |

The app uses a hash router, so routes work under GitHub Pages or other static hosts.

## Deployment

1. Configure the environment variables in the hosting platform.
2. Run `npm run build`.
3. Publish the generated `dist/` directory.

For GitHub Pages:

```bash
npm run deploy
```

In the repository's Pages settings, select the `gh-pages` branch as the deployment source.

## Project Structure

```text
src/
  components/       Reusable interface components
  context/          Shared jobs state
  data/             Departments and fallback content
  lib/              Supabase and API helpers
  pages/            Routed application pages
  utils/            Filtering and formatting utilities
  App.jsx           Routes and application layout
  main.jsx          React entry point
  styles.css        Application styles
supabase/
  functions/        Job alert and archive Edge Functions
img/               Repository image assets
```

## Contributing

Contributions are welcome. For changes:

1. Create a focused feature or fix branch.
2. Run `npm run build`.
3. Open a pull request with the behavior and testing summary.
