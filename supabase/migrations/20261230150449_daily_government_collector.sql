-- Dedicated non-login staging role. No web, admin, live-job, contact or subscriber privileges.
CREATE ROLE pjh_job_collector NOLOGIN NOINHERIT NOCREATEROLE NOCREATEDB NOBYPASSRLS;
GRANT pjh_job_collector TO CURRENT_USER;
GRANT USAGE ON SCHEMA publication_private TO pjh_job_collector;
ALTER TABLE public.collected_job_candidates ALTER COLUMN collected_by DROP NOT NULL;
ALTER TABLE public.collected_job_candidates ADD COLUMN collection_origin text NOT NULL DEFAULT 'administrator';
ALTER TABLE public.collected_job_candidates ADD CONSTRAINT collected_candidate_origin
  CHECK ((collection_origin='administrator' AND collected_by IS NOT NULL) OR
         (collection_origin='daily_collector' AND collected_by IS NULL));

-- This role cannot directly write the queue or published jobs. The private static
-- SECURITY DEFINER entry point is the only grant and cannot publish, review or delete.
CREATE FUNCTION publication_private.stage_official_candidate(p_source_url text,p_draft jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j public.jobs_public; k text; today date := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'pjh_job_collector' OR auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Dedicated collector role required' USING ERRCODE='42501';
  END IF;
  IF p_source_url IS NULL OR length(p_source_url)>2048 OR p_source_url !~* '^https://(www[.])?(njp[.]gov[.]pk|fpsc[.]gov[.]pk|ppsc[.]gop[.]pk|spsc[.]gov[.]pk|kppsc[.]gov[.]pk|bpsc[.]gob[.]pk)(/[^[:space:]]+|[?][^[:space:]]+)$'
    OR position(chr(92) in p_source_url)>0 OR p_draft IS NULL OR jsonb_typeof(p_draft)<>'object' OR octet_length(p_draft::text)>32000 THEN RETURN 'invalid'; END IF;
  IF NOT (p_draft ?& array['title','organization','city','province','category','industry','employment_type','post_date','deadline','summary','description','job_positions','apply_procedure','apply_link'])
    OR (p_draft - array['title','organization','city','province','category','industry','employment_type','post_date','deadline','summary','description','job_positions','apply_procedure','apply_link']) <> '{}'::jsonb THEN RETURN 'invalid'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_draft) AS e WHERE e.key<>'job_positions' AND (jsonb_typeof(e.value)<>'string' OR nullif(btrim(e.value #>> '{}'),'') IS NULL)) THEN RETURN 'invalid'; END IF;
  IF jsonb_typeof(p_draft->'job_positions') IS DISTINCT FROM 'array' THEN RETURN 'invalid'; END IF;
  IF jsonb_array_length(p_draft->'job_positions') NOT BETWEEN 1 AND 100 OR
    EXISTS(SELECT 1 FROM jsonb_array_elements(p_draft->'job_positions') e WHERE jsonb_typeof(e)<>'string' OR length(btrim(e #>> '{}')) NOT BETWEEN 1 AND 250) THEN RETURN 'invalid'; END IF;
  IF length(p_draft->>'title')>250 OR length(p_draft->>'organization')>250 OR length(p_draft->>'city')>100
    OR lower(btrim(p_draft->>'city')) IN ('unknown','not confirmed','not specified','n/a','pakistan','nationwide','various cities','multiple locations')
    OR length(p_draft->>'apply_link')>2048 OR p_draft->>'apply_link' !~ '^https://'
    OR p_draft->>'post_date' !~ '^\d{4}-\d{2}-\d{2}$' OR p_draft->>'deadline' !~ '^\d{4}-\d{2}-\d{2}$'
    OR p_draft->>'employment_type' NOT IN ('Full Time','Part Time','Contract','Internship','Remote') THEN RETURN 'invalid'; END IF;
  BEGIN
    j:=jsonb_populate_record(NULL::public.jobs_public,p_draft);
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN RETURN 'invalid';
  END;
  j.country:='In Pakistan'; j.location:=concat_ws(', ',j.city,j.province,j.country); j.type:='government'; j.source:=p_source_url;
  j.poster_image:=''; j.poster_path:='';
  IF NOT publication_private.valid_notice(j) OR j.deadline<today THEN RETURN 'invalid'; END IF;
  -- Match the common publication lock, and check even previously rejected candidates
  -- to prevent repeat daily collection. No record content returned.
  k:=lower(regexp_replace(btrim(j.title),'\s+',' ','g'))||'|'||lower(regexp_replace(btrim(j.organization),'\s+',' ','g'))||'|'||lower(regexp_replace(btrim(j.city),'\s+',' ','g'))||'|'||j.deadline::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(k,0));
  IF EXISTS(SELECT 1 FROM public.jobs_public p WHERE
    lower(regexp_replace(btrim(p.title),'\s+',' ','g'))=lower(regexp_replace(btrim(j.title),'\s+',' ','g'))
    AND lower(regexp_replace(btrim(p.organization),'\s+',' ','g'))=lower(regexp_replace(btrim(j.organization),'\s+',' ','g'))
    AND lower(regexp_replace(btrim(p.city),'\s+',' ','g'))=lower(regexp_replace(btrim(j.city),'\s+',' ','g')) AND p.deadline=j.deadline)
  OR EXISTS(SELECT 1 FROM public.collected_job_candidates p WHERE
    lower(regexp_replace(btrim(p.draft->>'title'),'\s+',' ','g'))=lower(regexp_replace(btrim(j.title),'\s+',' ','g'))
    AND lower(regexp_replace(btrim(p.draft->>'organization'),'\s+',' ','g'))=lower(regexp_replace(btrim(j.organization),'\s+',' ','g'))
    AND lower(regexp_replace(btrim(p.draft->>'city'),'\s+',' ','g'))=lower(regexp_replace(btrim(j.city),'\s+',' ','g')) AND p.draft->>'deadline'=j.deadline::text) THEN RETURN 'duplicate'; END IF;
  INSERT INTO public.collected_job_candidates(source_url,draft,collected_by,collection_origin)
  VALUES(p_source_url,p_draft,NULL,'daily_collector') ON CONFLICT DO NOTHING;
  IF FOUND THEN RETURN 'staged'; ELSE RETURN 'duplicate'; END IF;
END $$;
REVOKE ALL ON FUNCTION publication_private.stage_official_candidate(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION publication_private.stage_official_candidate(text,jsonb) TO pjh_job_collector;
-- The role is non-login, with no direct schema/table privileges beyond the explicitly granted entry point.
