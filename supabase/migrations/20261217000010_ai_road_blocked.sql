-- 010_ai_road_blocked.sql
-- Additive AI analysis columns (`road_blocked`, `sla_deadline`, `ai_source`)
-- and unified `reports_view` preserving all columns from 004, 007, and 008.

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS ai_source text NOT NULL DEFAULT 'mock',
  ADD COLUMN IF NOT EXISTS road_blocked boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sla_deadline timestamptz;

UPDATE public.reports
SET
  road_blocked = COALESCE(road_blocked, type = 'blockage'),
  sla_deadline = COALESCE(sla_deadline, sla_due_at)
WHERE sla_deadline IS NULL OR road_blocked IS NULL;

-- Runs alphabetically AFTER trg_reports_cluster_priority (from 004)
CREATE OR REPLACE FUNCTION public.reports_road_blocked_sla_fn()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.road_blocked IS NULL THEN
    NEW.road_blocked := (NEW.type = 'blockage');
  END IF;

  IF NEW.status = 'rejected' THEN
    NEW.road_blocked := false;
    NEW.sla_deadline := NULL;
  ELSIF NEW.sla_deadline IS NULL THEN
    NEW.sla_deadline := COALESCE(
      NEW.sla_due_at,
      COALESCE(NEW.created_at, now()) + make_interval(hours => public.sla_hours(COALESCE(NEW.severity, 3)))
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_road_blocked_sla ON public.reports;
CREATE TRIGGER trg_reports_road_blocked_sla
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.reports_road_blocked_sla_fn();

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
  road_blocked,
  cluster_count,
  cluster_id,
  priority,
  department,
  status,
  sla_due_at,
  sla_deadline,
  created_at,
  assigned_at,
  resolved_at,
  ST_Y(geom::geometry) AS lat,
  ST_X(geom::geometry) AS lng
FROM public.reports
WHERE coalesce(is_real, true) = true;
