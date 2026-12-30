BEGIN;
DO $$ BEGIN
 IF has_function_privilege('anon','publication_private.stage_official_candidate(text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','publication_private.stage_official_candidate(text,jsonb)','EXECUTE') OR has_function_privilege('service_role','publication_private.stage_official_candidate(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'staging function publicly granted'; END IF;
 IF has_table_privilege('pjh_job_collector','public.jobs_public','INSERT,UPDATE,DELETE') OR has_table_privilege('pjh_job_collector','public.collected_job_candidates','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('pjh_job_collector','public.contact_messages','SELECT') OR has_table_privilege('pjh_job_collector','public.subscribers','SELECT') THEN RAISE EXCEPTION 'collector excessive table access'; END IF;
END $$;
SET LOCAL ROLE pjh_job_collector;
DO $$
DECLARE today date := (now() AT TIME ZONE 'Asia/Karachi')::date; d jsonb; result text;
BEGIN
 d:=jsonb_build_object('title','Automated fixture engineer','organization','Synthetic fixture employer','city','Islamabad','province','Islamabad','category','Engineering','industry','Government','employment_type','Full Time','post_date',today,'deadline',today+7,'summary','Fixture only','description','Synthetic fixture only','job_positions',jsonb_build_array('Automated fixture engineer'),'apply_procedure','Official portal','apply_link','https://www.njp.gov.pk/jobs/fixture');
 result:=publication_private.stage_official_candidate('https://www.njp.gov.pk/jobs/fixture-collector',d);
 IF result<>'staged' THEN RAISE EXCEPTION 'collector expected staged, got %',result; END IF;
 IF publication_private.stage_official_candidate('https://www.fpsc.gov.pk/jobs/fixture-duplicate',d)<>'duplicate' THEN RAISE EXCEPTION 'cross-source repeat accepted'; END IF;
 IF publication_private.stage_official_candidate('https://www.njp.gov.pk/jobs/fixture-missing',d-'city')<>'invalid' THEN RAISE EXCEPTION 'missing field accepted'; END IF;
 IF publication_private.stage_official_candidate('https://njp.gov.pk.evil.test/jobs/fixture',d)<>'invalid' THEN RAISE EXCEPTION 'spoofed source accepted'; END IF;
 IF publication_private.stage_official_candidate('https://www.njp.gov.pk/jobs/fixture-expired',d||jsonb_build_object('deadline',today-1))<>'invalid' THEN RAISE EXCEPTION 'expired fixture accepted'; END IF;
 IF publication_private.stage_official_candidate('https://www.njp.gov.pk/jobs/fixture-extra',d||jsonb_build_object('status','published'))<>'invalid' THEN RAISE EXCEPTION 'publication override accepted'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.jobs_public WHERE title='Automated fixture engineer') THEN RAISE EXCEPTION 'draft published'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.collected_job_candidates WHERE draft->>'title'='Automated fixture engineer' AND status='pending' AND collection_origin='daily_collector' AND collected_by IS NULL AND published_job_id IS NULL) THEN RAISE EXCEPTION 'staging provenance incorrect'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}',true);
DO $$ DECLARE p uuid; BEGIN
 UPDATE public.collected_job_candidates SET status='published',review_note='Verified fixture after administrator review' WHERE draft->>'title'='Automated fixture engineer' RETURNING published_job_id INTO p;
 IF p IS NULL THEN RAISE EXCEPTION 'administrator could not publish staged candidate'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
