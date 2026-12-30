-- Administrator-only persistent candidate queue. No existing job data changes.
CREATE TABLE public.collected_job_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url text NOT NULL CHECK (
    length(source_url)<=2048 AND source_url ~* '^https://(www[.])?(njp[.]gov[.]pk|fpsc[.]gov[.]pk|ppsc[.]gop[.]pk|spsc[.]gov[.]pk|kppsc[.]gov[.]pk|bpsc[.]gob[.]pk)(/[^[:space:]]+|[?][^[:space:]]+)$'
    AND position(chr(92) in source_url)=0
  ),
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft)='object' AND octet_length(draft::text)<=32000
    AND draft ?& array['title','organization','city','province','category','industry','employment_type','post_date','deadline','summary','description','job_positions','apply_procedure','apply_link']
    AND (draft - array['title','organization','city','province','category','industry','employment_type','post_date','deadline','summary','description','job_positions','apply_procedure','apply_link'])='{}'::jsonb
    AND length(draft->>'title') BETWEEN 1 AND 250 AND length(draft->>'organization') BETWEEN 1 AND 250
    AND length(draft->>'city') BETWEEN 1 AND 100 AND length(draft->>'deadline')=10
    AND jsonb_typeof(draft->'job_positions')='array'
  ),
  collected_at timestamptz NOT NULL DEFAULT now(),
  collected_by uuid NOT NULL DEFAULT auth.uid(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
  review_note text CHECK (length(review_note)<=2000),
  reviewed_at timestamptz,
  reviewed_by uuid,
  published_job_id uuid,
  CHECK ((status='pending' AND reviewed_at IS NULL AND reviewed_by IS NULL AND review_note IS NULL AND published_job_id IS NULL)
    OR (status='rejected' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND length(btrim(review_note))>=3 AND published_job_id IS NULL)
    OR (status='published' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND length(btrim(review_note))>=3 AND published_job_id IS NOT NULL))
);
CREATE UNIQUE INDEX collected_candidate_dedup ON public.collected_job_candidates
  (source_url,lower(btrim(draft->>'title')),lower(btrim(draft->>'organization')),lower(btrim(draft->>'city')),(draft->>'deadline'))
  WHERE status IN ('pending','published');
CREATE INDEX collected_candidate_status_order ON public.collected_job_candidates(status,collected_at DESC,id DESC);
ALTER TABLE public.collected_job_candidates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collected_job_candidates FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.collected_job_candidates TO authenticated;
GRANT INSERT (source_url,draft) ON public.collected_job_candidates TO authenticated;
GRANT UPDATE (status,review_note) ON public.collected_job_candidates TO authenticated;
CREATE POLICY candidate_admin_read ON public.collected_job_candidates FOR SELECT TO authenticated USING ((select public.is_jobs_admin()));
CREATE POLICY candidate_admin_insert ON public.collected_job_candidates FOR INSERT TO authenticated
  WITH CHECK ((select public.is_jobs_admin()) AND collected_by=(select auth.uid()) AND status='pending');
CREATE POLICY candidate_admin_review ON public.collected_job_candidates FOR UPDATE TO authenticated
  USING ((select public.is_jobs_admin()) AND status='pending') WITH CHECK ((select public.is_jobs_admin()));
-- One atomic row transition: only a pending candidate can be rejected or published.
-- SECURITY INVOKER retains existing job RLS, triggers and administrator checks.
CREATE FUNCTION publication_private.review_collected_candidate() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.jobs_public;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_jobs_admin() THEN RAISE EXCEPTION 'Administrator review required'; END IF;
  IF OLD.status <> 'pending' OR NEW.status NOT IN ('published','rejected') OR NEW.review_note IS NULL OR length(btrim(NEW.review_note))<3 THEN
    RAISE EXCEPTION 'A pending candidate requires a review decision and note';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.source_url IS DISTINCT FROM OLD.source_url OR NEW.draft IS DISTINCT FROM OLD.draft
    OR NEW.collected_at IS DISTINCT FROM OLD.collected_at OR NEW.collected_by IS DISTINCT FROM OLD.collected_by THEN
    RAISE EXCEPTION 'Collected evidence is immutable; reject and submit a corrected candidate';
  END IF;
  NEW.reviewed_at := clock_timestamp(); NEW.reviewed_by := auth.uid(); NEW.review_note := btrim(NEW.review_note);
  IF NEW.status='published' THEN
    j := jsonb_populate_record(NULL::public.jobs_public,OLD.draft);
    -- The original source is retained privately and shown as the published source.
    -- No image, featured flag, archive flag, or caller-provided job ID is accepted.
    INSERT INTO public.jobs_public (title,organization,location,city,province,country,category,industry,type,employment_type,source,
      post_date,deadline,summary,description,requirements,job_positions,apply_procedure,apply_link,keywords,poster_image,poster_path,is_archived,is_featured)
    VALUES(j.title,j.organization,concat_ws(', ',j.city,j.province,'In Pakistan'),j.city,j.province,'In Pakistan',j.category,j.industry,'government',j.employment_type,OLD.source_url,
      j.post_date,j.deadline,j.summary,j.description,coalesce(j.job_positions,'{}'),coalesce(j.job_positions,'{}'),j.apply_procedure,j.apply_link,'{}','','',false,false)
    RETURNING id INTO NEW.published_job_id;
  ELSE
    NEW.published_job_id := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION publication_private.review_collected_candidate() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER collected_candidate_review BEFORE UPDATE ON public.collected_job_candidates
  FOR EACH ROW EXECUTE FUNCTION publication_private.review_collected_candidate();
