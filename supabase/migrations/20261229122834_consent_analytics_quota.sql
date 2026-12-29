-- Applied to production after passing database authorization regression checks.
-- A single bounded counter, no visitor/session/IP identifiers or event content.
CREATE SCHEMA IF NOT EXISTS analytics_private;
REVOKE ALL ON SCHEMA analytics_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA analytics_private TO service_role;
CREATE TABLE analytics_private.pjh_quota (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 minute_start timestamptz NOT NULL,
 minute_count integer NOT NULL CHECK(minute_count BETWEEN 0 AND 120),
 day_start date NOT NULL,
 day_count integer NOT NULL CHECK(day_count BETWEEN 0 AND 3000)
);
ALTER TABLE analytics_private.pjh_quota ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON analytics_private.pjh_quota FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON analytics_private.pjh_quota TO service_role;
INSERT INTO analytics_private.pjh_quota VALUES(true,date_trunc('minute',now()),0,(now() AT TIME ZONE 'UTC')::date,0);
CREATE FUNCTION public.claim_pjh_analytics_quota() RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE minute_now timestamptz := date_trunc('minute',clock_timestamp());
day_now date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
claimed boolean;
BEGIN
 UPDATE analytics_private.pjh_quota
 SET minute_start=minute_now, minute_count=CASE WHEN minute_start=minute_now THEN minute_count+1 ELSE 1 END,
     day_start=day_now, day_count=CASE WHEN day_start=day_now THEN day_count+1 ELSE 1 END
 WHERE singleton
 AND (minute_start<minute_now OR (minute_start=minute_now AND minute_count<120))
 AND (day_start<day_now OR (day_start=day_now AND day_count<3000))
 RETURNING true INTO claimed;
 RETURN COALESCE(claimed,false);
END;
$$;
REVOKE ALL ON FUNCTION public.claim_pjh_analytics_quota() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_pjh_analytics_quota() TO service_role;
