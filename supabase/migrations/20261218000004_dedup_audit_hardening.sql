-- 20261218000004_dedup_audit_hardening.sql
-- Removes overlapping legacy BEFORE triggers on public.reports, deduplicates any
-- duplicate image_hash rows cleanly, and guarantees reports_view omits PII columns.

-- 1. Deduplicate any reports sharing the same non-null image_hash (keep earliest)
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (PARTITION BY image_hash ORDER BY created_at ASC, id ASC) AS rn
  FROM public.reports
  WHERE image_hash IS NOT NULL
)
DELETE FROM public.reports r
USING ranked d
WHERE r.id = d.id
  AND d.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS reports_hash_uq
  ON public.reports (image_hash)
  WHERE image_hash IS NOT NULL;

-- 2. Drop redundant overlapping BEFORE INSERT triggers from earlier iterations
DROP TRIGGER IF EXISTS trg_reports_road_blocked_sla ON public.reports;
DROP FUNCTION IF EXISTS public.reports_road_blocked_sla_fn();

DROP TRIGGER IF EXISTS trg_reports_z_ecosystem_rewards ON public.reports;
DROP FUNCTION IF EXISTS public.reports_ecosystem_rewards_fn();

-- 3. Reaffirm single authoritative reports_view hiding client_id, image_hash, and user_id PII
DROP VIEW IF EXISTS public.reports_view;
CREATE VIEW public.reports_view AS
SELECT
  id,
  image_url,
  after_image_url,
  gps_accuracy,
  category,
  type,
  severity,
  is_real,
  confidence,
  lanes_blocked,
  extent,
  likely_temporary,
  needs_confirmation,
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
WHERE coalesce(is_real, true) = true;
