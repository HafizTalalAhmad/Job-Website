BEGIN;
DO $$
BEGIN
  IF has_function_privilege('anon','public.record_pjh_aggregate(text,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.claim_pjh_aggregate_batch()','EXECUTE')
    OR has_function_privilege('anon','public.finish_pjh_aggregate_batch(jsonb,boolean)','EXECUTE')
    OR has_table_privilege('anon','analytics_private.pjh_aggregate_buckets','SELECT')
    OR has_table_privilege('authenticated','analytics_private.pjh_aggregate_buckets','INSERT') THEN
    RAISE EXCEPTION 'public aggregate privileges';
  END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE n int; r record;
BEGIN
  IF public.record_pjh_aggregate('admin','page_view') THEN RAISE EXCEPTION 'private category accepted'; END IF;
  IF NOT public.record_pjh_aggregate('home','page_view') THEN RAISE EXCEPTION 'counter failed'; END IF;
  IF NOT public.record_pjh_aggregate('home','page_view') THEN RAISE EXCEPTION 'counter failed'; END IF;
  SELECT page_views INTO n FROM analytics_private.pjh_aggregate_buckets WHERE category='home';
  IF n <> 2 THEN RAISE EXCEPTION 'aggregate count mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM public.claim_pjh_aggregate_batch()) THEN RAISE EXCEPTION 'current bucket exported'; END IF;
  INSERT INTO analytics_private.pjh_aggregate_buckets(bucket_start,category,page_views) VALUES (date_trunc('hour',now()) - interval '1 hour','home',9);
  SELECT * INTO r FROM public.claim_pjh_aggregate_batch();
  IF r.page_views <> 9 THEN RAISE EXCEPTION 'closed bucket failed'; END IF;
  IF EXISTS (SELECT 1 FROM public.claim_pjh_aggregate_batch()) THEN RAISE EXCEPTION 'duplicate claim'; END IF;
  PERFORM public.finish_pjh_aggregate_batch(jsonb_build_array(jsonb_build_object('bucket_start',r.bucket_start,'category',r.category)),true);
  IF NOT EXISTS(SELECT 1 FROM analytics_private.pjh_aggregate_buckets WHERE state='sent') THEN RAISE EXCEPTION 'finish failed'; END IF;
END $$;
ROLLBACK;
