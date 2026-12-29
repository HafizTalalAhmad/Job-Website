BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}',true);
DO $$
DECLARE today date := (now() AT TIME ZONE 'Asia/Karachi')::date; c uuid; p uuid; d jsonb;
BEGIN
 d:=jsonb_build_object('title','Queue fixture engineer','organization','Synthetic test employer','city','Islamabad','province','Islamabad','category','Engineering','industry','Government','employment_type','Full Time','post_date',today,'deadline',today+7,'summary','Verified fixture summary','description','Synthetic test only','job_positions',jsonb_build_array('Queue fixture engineer'),'apply_procedure','Apply through official portal','apply_link','https://www.njp.gov.pk/jobs/fixture');
 INSERT INTO public.collected_job_candidates(source_url,draft) VALUES('https://www.njp.gov.pk/jobs/fixture',d) RETURNING id INTO c;
 IF EXISTS(SELECT 1 FROM public.jobs_public WHERE title='Queue fixture engineer') THEN RAISE EXCEPTION 'draft leaked to jobs'; END IF;
 PERFORM set_config('queue.fixture_id',c::text,true);
 BEGIN INSERT INTO public.collected_job_candidates(source_url,draft) VALUES('https://www.njp.gov.pk/jobs/fixture',d); RAISE EXCEPTION 'duplicate accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO public.collected_job_candidates(source_url,draft) VALUES('https://www.njp.gov.pk.evil.com/jobs/fixture',d); RAISE EXCEPTION 'unapproved host accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE public.collected_job_candidates SET status='published' WHERE id=c; RAISE EXCEPTION 'review note bypass'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'A pending candidate requires a review decision and note' THEN RAISE; END IF; END;
 UPDATE public.collected_job_candidates SET status='published',review_note='Original official notice checked' WHERE id=c RETURNING published_job_id INTO p;
 IF p IS NULL OR NOT EXISTS(SELECT 1 FROM public.jobs_public WHERE id=p AND source='https://www.njp.gov.pk/jobs/fixture') THEN RAISE EXCEPTION 'atomic publish failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.collected_job_candidates WHERE id=c AND (reviewed_by IS NULL OR reviewed_at IS NULL OR status<>'published')) THEN RAISE EXCEPTION 'review audit missing'; END IF;
 UPDATE public.collected_job_candidates SET status='rejected',review_note='No second review' WHERE id=c;
 IF FOUND THEN RAISE EXCEPTION 'terminal decision changed'; END IF;
 INSERT INTO public.collected_job_candidates(source_url,draft) VALUES('https://www.njp.gov.pk/jobs/reject',d||jsonb_build_object('title','Queue rejected fixture')) RETURNING id INTO c;
 UPDATE public.collected_job_candidates SET status='rejected',review_note='Source cancelled' WHERE id=c;
 IF EXISTS(SELECT 1 FROM public.jobs_public WHERE title='Queue rejected fixture') THEN RAISE EXCEPTION 'rejected draft published'; END IF;
 INSERT INTO public.collected_job_candidates(source_url,draft) VALUES('https://www.njp.gov.pk/jobs/expired',d||jsonb_build_object('title','Queue expired fixture','deadline',today-1)) RETURNING id INTO c;
 BEGIN UPDATE public.collected_job_candidates SET status='published',review_note='Invalid fixture must fail' WHERE id=c; RAISE EXCEPTION 'expired candidate published'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Publication requires complete current vacancy details and a trusted poster reference' THEN RAISE; END IF; END;
 IF NOT EXISTS(SELECT 1 FROM public.collected_job_candidates WHERE id=c AND status='pending' AND published_job_id IS NULL) THEN RAISE EXCEPTION 'failed publication did not roll back'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002"}',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.collected_job_candidates) THEN RAISE EXCEPTION 'nonadmin queue read'; END IF;
 UPDATE public.collected_job_candidates SET status='published',review_note='Unauthorized' WHERE id=current_setting('queue.fixture_id')::uuid;
 IF FOUND THEN RAISE EXCEPTION 'nonadmin changed candidate'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF has_table_privilege('anon','public.collected_job_candidates','SELECT') THEN RAISE EXCEPTION 'anonymous candidate select grant'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.jobs_public WHERE title='Queue fixture engineer') THEN RAISE EXCEPTION 'approved fixture not publicly readable'; END IF;
 IF EXISTS(SELECT 1 FROM public.jobs_public WHERE title IN ('Queue rejected fixture','Queue expired fixture')) THEN RAISE EXCEPTION 'unapproved job visible'; END IF;
END $$;
ROLLBACK;
