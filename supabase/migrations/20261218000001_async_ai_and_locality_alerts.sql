-- 20261218000001_async_ai_and_locality_alerts.sql
-- Save-first, analyze-later pipeline:
-- 1) Async AI lifecycle columns (`ai_status`, `user_hint_category`, `analyzed_at`, `notified_at`, `alert_radius_m`)
-- 2) `'pending_ai'` report status while queued before AI verification
-- 3) `area_notifications` table + Realtime for 1 km / 1.5 km locality dispatch AFTER AI completes
-- 4) Unified clustering, hospital-aware priority, SLA, and rewards triggers gated on verified completion

-- 1. Async AI status lifecycle columns on reports
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS ai_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS user_hint_category text,
  ADD COLUMN IF NOT EXISTS analyzed_at timestamptz,
  ADD COLUMN IF NOT EXISTS notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS alert_radius_m integer NOT NULL DEFAULT 1000;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_ai_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_ai_status_check
  CHECK (ai_status IN ('pending', 'processing', 'completed', 'failed', 'rejected'));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_status_check
  CHECK (status IN ('pending_ai', 'open', 'assigned', 'in_progress', 'resolved', 'rejected'));

-- Preserve all existing seeded/open/resolved reports as already analyzed
UPDATE public.reports
SET ai_status = CASE
  WHEN status = 'rejected' THEN 'rejected'
  WHEN status = 'pending_ai' THEN 'pending'
  ELSE 'completed'
END
WHERE ai_status = 'pending' AND status <> 'pending_ai';

-- 2. Locality notifications table (written only AFTER AI verifies & categorizes)
CREATE TABLE IF NOT EXISTS public.area_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  target_user_id uuid,
  category text NOT NULL,
  severity integer NOT NULL DEFAULT 3,
  title text NOT NULL,
  body text NOT NULL,
  radius_m integer NOT NULL DEFAULT 1000,
  geom geography(point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS area_notifications_geom_idx
  ON public.area_notifications USING GIST (geom);

CREATE INDEX IF NOT EXISTS area_notifications_report_idx
  ON public.area_notifications (report_id, created_at DESC);

ALTER TABLE public.area_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read area_notifications" ON public.area_notifications;
CREATE POLICY "Public read area_notifications"
  ON public.area_notifications FOR SELECT
  USING (true);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.area_notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Unified BEFORE INSERT/UPDATE trigger:
--    Hold pending_ai reports out of clustering/SLA/rewards until AI verifies & marks ai_status = 'completed'
DROP TRIGGER IF EXISTS trg_reports_road_blocked_sla ON public.reports;
DROP TRIGGER IF EXISTS trg_reports_z_ecosystem_rewards ON public.reports;

CREATE OR REPLACE FUNCTION public.apply_report_clustering_and_priority()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_cluster_id uuid;
  v_cluster_count integer;
  v_near_hospital boolean;
  v_priority double precision;
  v_ref_time timestamptz;
BEGIN
  IF NEW.created_at IS NULL THEN
    NEW.created_at := now();
  END IF;

  -- Keep seed/legacy direct inserts (open/assigned/resolved without pending_ai) marked completed
  IF TG_OP = 'INSERT' AND NEW.status <> 'pending_ai' AND NEW.ai_status = 'pending' THEN
    NEW.ai_status := CASE
      WHEN NEW.status = 'rejected' THEN 'rejected'
      ELSE 'completed'
    END;
  END IF;

  -- Pending async AI queue: store safely without dispatching, clustering, or scoring yet
  IF NEW.status = 'pending_ai' OR NEW.ai_status IN ('pending', 'processing') THEN
    NEW.department := COALESCE(NULLIF(trim(NEW.department), ''), 'Civic Maintenance');
    NEW.cluster_count := 1;
    NEW.priority := 0;
    NEW.sla_due_at := NULL;
    NEW.sla_deadline := NULL;
    NEW.reward_points := 0;
    NEW.worker_payout_inr := 0;
    IF NEW.payout_status IS NULL THEN
      NEW.payout_status := 'pending';
    END IF;
    RETURN NEW;
  END IF;

  -- Rejected fake/non-street photo: suppress completely
  IF NEW.status = 'rejected' OR NEW.ai_status = 'rejected' THEN
    NEW.is_real := false;
    NEW.road_blocked := false;
    NEW.cluster_count := 1;
    NEW.priority := 0;
    NEW.sla_due_at := NULL;
    NEW.sla_deadline := NULL;
    NEW.reward_points := 0;
    NEW.worker_payout_inr := 0;
    IF NEW.payout_status IS NULL THEN
      NEW.payout_status := 'pending';
    END IF;
    RETURN NEW;
  END IF;

  -- Verified incident ('open' / 'assigned' / 'in_progress' / 'resolved')
  IF NEW.road_blocked IS NULL THEN
    NEW.road_blocked := (NEW.type = 'blockage');
  END IF;

  IF NEW.department IS NULL OR trim(NEW.department) = '' THEN
    NEW.department := public.department_for(NEW.category);
  END IF;

  v_ref_time := COALESCE(NEW.analyzed_at, NEW.created_at, now());
  IF NEW.sla_due_at IS NULL OR (TG_OP = 'UPDATE' AND (OLD.status = 'pending_ai' OR OLD.severity IS DISTINCT FROM NEW.severity)) THEN
    NEW.sla_due_at := v_ref_time + make_interval(hours => public.sla_hours(COALESCE(NEW.severity, 3)));
  END IF;
  IF NEW.sla_deadline IS NULL OR (TG_OP = 'UPDATE' AND (OLD.status = 'pending_ai' OR OLD.severity IS DISTINCT FROM NEW.severity)) THEN
    NEW.sla_deadline := NEW.sla_due_at;
  END IF;

  -- Cluster with verified active reports within 100 m & 2 hours
  SELECT r.cluster_id
    INTO v_existing_cluster_id
  FROM public.reports r
  WHERE r.id <> NEW.id
    AND r.category = NEW.category
    AND r.status NOT IN ('pending_ai', 'resolved', 'rejected')
    AND r.ai_status IN ('completed', 'failed')
    AND r.geom IS NOT NULL
    AND r.created_at >= (NEW.created_at - interval '2 hours')
    AND r.created_at <= (NEW.created_at + interval '2 hours')
    AND ST_DWithin(r.geom, NEW.geom, 100)
    AND r.cluster_id IS NOT NULL
  ORDER BY r.created_at ASC
  LIMIT 1;

  NEW.cluster_id := COALESCE(NEW.cluster_id, v_existing_cluster_id, gen_random_uuid());

  SELECT count(*)::integer
    INTO v_cluster_count
  FROM public.reports r
  WHERE r.id <> NEW.id
    AND r.status NOT IN ('pending_ai', 'resolved', 'rejected')
    AND r.ai_status IN ('completed', 'failed')
    AND (r.cluster_id = NEW.cluster_id OR (
      r.type = NEW.type
      AND r.created_at >= (NEW.created_at - interval '2 hours')
      AND r.created_at <= (NEW.created_at + interval '2 hours')
      AND ST_DWithin(r.geom, NEW.geom, 100)
    ));

  NEW.cluster_count := GREATEST(1, v_cluster_count + 1);

  SELECT EXISTS (
    SELECT 1
    FROM public.critical_zones cz
    WHERE cz.zone_type = 'hospital'
      AND ST_DWithin(cz.geom, NEW.geom, cz.radius_m)
  ) INTO v_near_hospital;

  v_priority := public.compute_report_priority(
    COALESCE(NEW.severity, 3),
    NEW.cluster_count,
    COALESCE(NEW.road_factor, 1.0),
    v_near_hospital
  ) + (CASE WHEN COALESCE(NEW.road_blocked, true) THEN 5 ELSE 0 END);

  NEW.priority := v_priority;

  IF NEW.reward_points IS NULL OR NEW.reward_points = 0 THEN
    NEW.reward_points := 25;
  END IF;

  IF NEW.worker_payout_inr IS NULL OR NEW.worker_payout_inr = 0 OR (TG_OP = 'UPDATE' AND (OLD.status = 'pending_ai' OR OLD.severity IS DISTINCT FROM NEW.severity)) THEN
    NEW.worker_payout_inr := 200 + (COALESCE(NEW.severity, 3) * 150);
  END IF;

  IF NEW.payout_status IS NULL THEN
    NEW.payout_status := CASE WHEN NEW.status = 'resolved' THEN 'paid' ELSE 'pending' END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_cluster_priority ON public.reports;
CREATE TRIGGER trg_reports_cluster_priority
  BEFORE INSERT OR UPDATE OF ai_status, status, category, severity, type, road_blocked ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_report_clustering_and_priority();

-- 4. Unified AFTER INSERT/UPDATE trigger: synchronize verified active siblings cleanly
CREATE OR REPLACE FUNCTION public.reports_after_insert_cluster_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_cluster_id uuid;
  v_cluster_count int;
  v_matched_ids uuid[];
BEGIN
  IF pg_trigger_depth() > 1
     OR NEW.geom IS NULL
     OR NEW.status IN ('pending_ai', 'resolved', 'rejected')
     OR NEW.ai_status IN ('pending', 'processing', 'rejected') THEN
    RETURN NEW;
  END IF;

  SELECT
    array_agg(r.id),
    coalesce(
      (array_agg(r.cluster_id ORDER BY r.created_at ASC) FILTER (WHERE r.cluster_id IS NOT NULL))[1],
      NEW.cluster_id,
      gen_random_uuid()
    ),
    count(*)::int
  INTO
    v_matched_ids,
    v_cluster_id,
    v_cluster_count
  FROM public.reports r
  WHERE r.category = NEW.category
    AND r.status NOT IN ('pending_ai', 'resolved', 'rejected')
    AND r.ai_status IN ('completed', 'failed')
    AND r.geom IS NOT NULL
    AND r.created_at >= NEW.created_at - interval '2 hours'
    AND r.created_at <= NEW.created_at + interval '2 hours'
    AND ST_DWithin(r.geom, NEW.geom, 100);

  IF v_matched_ids IS NOT NULL AND array_length(v_matched_ids, 1) > 0 THEN
    UPDATE public.reports r
    SET
      cluster_id = v_cluster_id,
      cluster_count = v_cluster_count,
      priority = public.compute_report_priority(
        coalesce(r.severity, 3),
        v_cluster_count,
        coalesce(r.road_factor, 1.0),
        EXISTS (
          SELECT 1
          FROM public.critical_zones cz
          WHERE cz.zone_type = 'hospital'
            AND ST_DWithin(cz.geom, r.geom, cz.radius_m)
        )
      ) + (CASE WHEN coalesce(r.road_blocked, true) THEN 5 ELSE 0 END)
    WHERE r.id = ANY(v_matched_ids);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_after_insert_cluster ON public.reports;
CREATE TRIGGER trg_reports_after_insert_cluster
  AFTER INSERT OR UPDATE OF ai_status, status, category, severity ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.reports_after_insert_cluster_fn();

-- 5. Exclude unverified pending_ai reports from proximity alert RPC
CREATE OR REPLACE FUNCTION public.reports_near(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision DEFAULT 1000
)
RETURNS TABLE (
  id uuid,
  image_url text,
  category text,
  type text,
  severity integer,
  ai_description text,
  cluster_count integer,
  priority double precision,
  department text,
  status text,
  created_at timestamptz,
  lat double precision,
  lng double precision,
  distance_m double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    r.id,
    r.image_url,
    r.category,
    r.type,
    r.severity,
    r.ai_description,
    r.cluster_count,
    r.priority,
    r.department,
    r.status,
    r.created_at,
    ST_Y(r.geom::geometry) AS lat,
    ST_X(r.geom::geometry) AS lng,
    ST_Distance(
      r.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    ) AS distance_m
  FROM public.reports r
  WHERE r.status NOT IN ('pending_ai', 'resolved', 'rejected')
    AND r.ai_status IN ('completed', 'failed')
    AND COALESCE(r.is_real, true) = true
    AND ST_DWithin(
      r.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_m
    )
  ORDER BY distance_m ASC;
$$;

-- 6. Refresh reports_view preserving all existing fields plus async AI lifecycle fields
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
