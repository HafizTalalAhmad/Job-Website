BEGIN;
SET LOCAL ROLE service_role;
DO $$ BEGIN
 FOR i IN 1..120 LOOP
   IF NOT public.claim_pjh_analytics_quota() THEN RAISE EXCEPTION 'quota rejected too early'; END IF;
 END LOOP;
 IF public.claim_pjh_analytics_quota() THEN RAISE EXCEPTION 'minute cap exceeded'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.claim_pjh_analytics_quota()','EXECUTE') OR has_function_privilege('authenticated','public.claim_pjh_analytics_quota()','EXECUTE') THEN RAISE EXCEPTION 'public execution allowed'; END IF;
 IF has_table_privilege('anon','analytics_private.pjh_quota','SELECT') OR has_table_privilege('authenticated','analytics_private.pjh_quota','UPDATE') THEN RAISE EXCEPTION 'public table access allowed'; END IF;
END $$;
ROLLBACK;
