# Pakistan Jobs Hub

A responsive React job website for discovering government and private job opportunities across Pakistan.

## Features

- Government, private, and all-job listings
- Search and filters for location, profession, industry, organization, and date
- Job details, application links, and job posters
- Department and archive pages
- Blog and contact pages
- Supabase integration for jobs, subscribers, and contact messages
- Supabase Auth for the admin area
- Dark and light themes

## Tech Stack

- React
- React Router
- Vite
- Vanilla CSS
- Supabase

## Setup

Requirements:

- Node.js 18 or newer
- npm
- Supabase project

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

## Environment Variables

Add the following values to `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
VITE_SUPABASE_POSTER_BUCKET=job-posters
VITE_ADMIN_PASSCODE=A_STRONG_LOCAL_PASSCODE
```

Do not use a Supabase service-role key in a `VITE_*` variable.

Without Supabase configuration, the app uses browser local storage for development.

## Supabase

Create the following tables:

- `jobs_public`
- `contact_messages`
- `subscribers`
- `admin_users`

Create a public Storage bucket named `job-posters`.

For production:

1. Enable Row Level Security on the tables.
2. Allow the public to read jobs and submit contact messages or subscriptions.
3. Allow only authenticated users in `admin_users` to manage private data.
4. Create an administrator in Supabase Auth and add its UUID to `admin_users`.
5. Open `/#/admin` to sign in.

The repository includes Edge Functions for:

- Sending subscriber job alerts
- Archiving jobs after their deadlines

Server secrets for the functions should be configured with the Supabase CLI and must never be placed in the frontend environment.

## Scripts

```bash
npm run dev       # Start development server
npm run build     # Create production build
npm run preview   # Preview production build
npm run deploy    # Deploy dist to GitHub Pages
```

## Deployment

Build and publish the `dist` directory:

```bash
npm run build
```

For GitHub Pages:

```bash
npm run deploy
```

## Project Structure

```text
src/
  components/  Reusable UI components
  context/     Shared application state
  data/        Static data
  lib/         API and Supabase helpers
  pages/       Application routes
  utils/       Utility functions
  App.jsx
  main.jsx
  styles.css

supabase/
  functions/   Supabase Edge Functions

img/           Repository images
```
