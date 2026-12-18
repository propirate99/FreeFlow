-- 20261218000005_privacy_human_filter.sql
-- Adds human/privacy safety flags, allows clearing image_url on rejected rows,
-- quarantines existing indoor/human/low-confidence test rows, purges linked alerts,
-- and enforces privacy masking at the public reports_view boundary.

-- 1. Add human/privacy flags & allow null image_url when purged on rejection
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS contains_person boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS person_is_main_subject boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_real boolean NOT NULL DEFAULT true;

ALTER TABLE public.reports
  ALTER COLUMN image_url DROP NOT NULL;

-- 2. Quarantine & clean up existing indoor/person/low-confidence rows right away
UPDATE public.reports
SET
  status = 'rejected',
  ai_status = 'rejected',
  is_real = false,
  contains_person = true,
  person_is_main_subject = true,
  image_url = NULL
WHERE
  COALESCE(confidence, 0.5) < 0.45
  OR ai_description ILIKE '%indoors%'
  OR ai_description ILIKE '%person%'
  OR ai_description ILIKE '%people%'
  OR ai_description ILIKE '%laptop%'
  OR ai_description ILIKE '%selfie%'
  OR ai_description ILIKE '%face%'
  OR ai_description ILIKE '%portrait%'
  OR ai_description ILIKE '%not related to any road%';

-- Remove stale notifications linked to rejected / indoor / non-real photos
DELETE FROM public.area_notifications
WHERE report_id IN (
  SELECT id FROM public.reports WHERE status = 'rejected' OR is_real = false
);

-- 3. Enforce privacy AT THE DATABASE VIEW LEVEL:
--    - Never expose 'rejected' or non-real photos publicly
--    - Never expose raw image_url publicly if contains_person = true
DROP VIEW IF EXISTS public.reports_view;
CREATE VIEW public.reports_view AS
SELECT
  id,
  CASE
    WHEN contains_person = true THEN NULL
    ELSE image_url
  END AS image_url,
  after_image_url,
  gps_accuracy,
  category,
  type,
  severity,
  confidence,
  lanes_blocked,
  extent,
  likely_temporary,
  needs_confirmation,
  contains_person,
  person_is_main_subject,
  is_real,
  ai_description,
  ai_source,
  ai_status,
  user_hint_category,
  analyzed_at,
  notified_at,
  alert_radius_m,
  road_blocked,
  cluster_count,
  cluster_id,
  priority,
  department,
  status,
  sla_due_at,
  sla_deadline,
  expires_at,
  last_confirmed_at,
  confirm_count,
  deny_count,
  verified,
  resolution_source,
  tile_key,
  reward_points,
  worker_payout_inr,
  payout_status,
  created_at,
  assigned_at,
  resolved_at,
  ST_Y(geom::geometry) AS lat,
  ST_X(geom::geometry) AS lng
FROM public.reports
WHERE status <> 'rejected'
  AND is_real = true;
