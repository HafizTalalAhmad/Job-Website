-- Preserve the existing daily archive schedule, without a network or embedded bearer secret.
do $$
declare archive_job_id bigint;
begin
  select jobid into strict archive_job_id from cron.job
    where jobname = 'auto-archive-jobs-daily' and username = 'postgres' and active;
  perform cron.alter_job(job_id := archive_job_id,
    command := $job$update public.jobs_public
      set is_archived = true
      where is_archived = false
        and deadline <= ((now() at time zone 'UTC')::date - 30);$job$);
end $$;