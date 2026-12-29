-- First-party anonymous counters: no visitor identifiers, URLs, or raw event records.
CREATE TABLE analytics_private.pjh_aggregate_quota (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  minute_start timestamptz NOT NULL, minute_count int NOT NULL CHECK (minute_count BETWEEN 0 AND 120),
  day_start date NOT NULL, day_count int NOT NULL CHECK (day_count BETWEEN 0 AND 30000)
);
INSERT INTO analytics_private.pjh_aggregate_quota VALUES(true,date_trunc('minute',now()),0,(now() AT TIME ZONE 'UTC')::date,0);
CREATE TABLE analytics_private.pjh_aggregate_buckets (
  bucket_start timestamptz NOT NULL,
  category text NOT NULL CHECK (category IN ('home','all_jobs','government_jobs','private_jobs','job_detail','job_directory','archives','blog','information')),
  page_views int NOT NULL DEFAULT 0 CHECK (page_views BETWEEN 0 AND 30000),
  application_clicks int NOT NULL DEFAULT 0 CHECK (application_clicks BETWEEN 0 AND 30000),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','claimed','sent','failed')),
  PRIMARY KEY (bucket_start,category)
);
ALTER TABLE analytics_private.pjh_aggregate_quota ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_private.pjh_aggregate_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON analytics_private.pjh_aggregate_quota, analytics_private.pjh_aggregate_buckets FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON analytics_private.pjh_aggregate_quota TO service_role;
GRANT SELECT, INSERT, UPDATE ON analytics_private.pjh_aggregate_buckets TO service_role;
CREATE FUNCTION public.record_pjh_aggregate(p_category text,p_action text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE stamp timestamptz := clock_timestamp();
minute_now timestamptz := date_trunc('minute',stamp);
day_now date := (stamp AT TIME ZONE 'UTC')::date;
bucket timestamptz := date_bin(interval '15 minutes',stamp,timestamptz '2000-01-01 00:00:00+00');
claimed boolean;
BEGIN
  IF p_category IS NULL OR p_category NOT IN ('home','all_jobs','government_jobs','private_jobs','job_detail','job_directory','archives','blog','information')
   OR p_action IS NULL OR (p_action <> 'page_view' AND NOT (p_action='application_click' AND p_category='job_detail')) THEN
    RETURN false;
  END IF;
  UPDATE analytics_private.pjh_aggregate_quota
  SET minute_start=minute_now, minute_count=CASE WHEN minute_start=minute_now THEN minute_count+1 ELSE 1 END,
      day_start=day_now, day_count=CASE WHEN day_start=day_now THEN day_count+1 ELSE 1 END
  WHERE singleton AND (minute_start<minute_now OR (minute_start=minute_now AND minute_count<120))
  AND (day_start<day_now OR (day_start=day_now AND day_count<30000))
  RETURNING true INTO claimed;
  IF NOT COALESCE(claimed,false) THEN RETURN false; END IF;
  INSERT INTO analytics_private.pjh_aggregate_buckets AS b(bucket_start,category,page_views,application_clicks)
  VALUES(bucket,p_category,(p_action='page_view')::int,(p_action='application_click')::int)
  ON CONFLICT (bucket_start,category) DO UPDATE SET page_views=b.page_views+EXCLUDED.page_views,application_clicks=b.application_clicks+EXCLUDED.application_clicks
  WHERE b.state='pending';
  RETURN FOUND;
END;
$$;
-- Closed intervals only; atomically claim, avoiding concurrent duplicate sends.
CREATE FUNCTION public.claim_pjh_aggregate_batch()
RETURNS TABLE(bucket_start timestamptz,category text,page_views int,application_clicks int)
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  WITH chosen AS (
    SELECT b.bucket_start,b.category FROM analytics_private.pjh_aggregate_buckets b
    WHERE b.state='pending' AND b.bucket_start + interval '17 minutes' <= clock_timestamp()
      AND b.bucket_start >= clock_timestamp()-interval '48 hours'
    ORDER BY b.bucket_start,b.category LIMIT 20 FOR UPDATE SKIP LOCKED
  )
  UPDATE analytics_private.pjh_aggregate_buckets b SET state='claimed'
  FROM chosen c WHERE b.bucket_start=c.bucket_start AND b.category=c.category
  RETURNING b.bucket_start,b.category,b.page_views,b.application_clicks;
$$;
CREATE FUNCTION public.finish_pjh_aggregate_batch(p_rows jsonb,p_sent boolean) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  UPDATE analytics_private.pjh_aggregate_buckets b SET state=CASE WHEN p_sent THEN 'sent' ELSE 'failed' END
  FROM jsonb_to_recordset(p_rows) AS r(bucket_start timestamptz,category text)
  WHERE b.bucket_start=r.bucket_start AND b.category=r.category AND b.state='claimed';
$$;
REVOKE ALL ON FUNCTION public.record_pjh_aggregate(text,text),public.claim_pjh_aggregate_batch(),public.finish_pjh_aggregate_batch(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_pjh_aggregate(text,text),public.claim_pjh_aggregate_batch(),public.finish_pjh_aggregate_batch(jsonb,boolean) TO service_role;
