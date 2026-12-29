-- Public scheduler credential only; JWT verification remains enabled.
-- The export route exposes no data and atomically claims only server-generated closed buckets.
SELECT cron.schedule('pjh-aggregate-ga4-export','3,18,33,48 * * * *',$cron$
SELECT net.http_post(
 url := 'https://cjrtfplzbrmfnopsucyg.supabase.co/functions/v1/aggregate-traffic',
 headers := jsonb_build_object('Content-Type','application/json','apikey','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqcnRmcGx6YnJtZm5vcHN1Y3lnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NjE1NDksImV4cCI6MjA4OTAzNzU0OX0.y0Xi6LEFoBvJyDvF68NCIFphdOtQ8VU5kCA4TSRKlYA','Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqcnRmcGx6YnJtZm5vcHN1Y3lnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NjE1NDksImV4cCI6MjA4OTAzNzU0OX0.y0Xi6LEFoBvJyDvF68NCIFphdOtQ8VU5kCA4TSRKlYA','x-pjh-client','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqcnRmcGx6YnJtZm5vcHN1Y3lnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NjE1NDksImV4cCI6MjA4OTAzNzU0OX0.y0Xi6LEFoBvJyDvF68NCIFphdOtQ8VU5kCA4TSRKlYA'),
 body := '{"type":"pjh-export-v1"}'::jsonb, timeout_milliseconds := 15000
);
$cron$);
