-- 007_resolve.sql
-- Adds after_image_url for clearance proof, keeps reports_view unified, and exposes resolve_report RPC.

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS after_image_url text;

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
  cluster_count,
  cluster_id,
  priority,
  department,
  status,
  sla_due_at,
  ai_source,
  created_at,
  assigned_at,
  resolved_at,
  ST_Y(geom::geometry) AS lat,
  ST_X(geom::geometry) AS lng
FROM public.reports
WHERE coalesce(is_real, true) = true;

CREATE OR REPLACE FUNCTION public.resolve_report(
  p_id uuid,
  p_after_url text DEFAULT NULL
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row public.reports;
BEGIN
  UPDATE public.reports
  SET
    status = 'resolved',
    resolved_at = now(),
    after_image_url = coalesce(p_after_url, after_image_url),
    resolution_image_url = coalesce(p_after_url, resolution_image_url)
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report % not found', p_id;
  END IF;

  RETURN v_row;
END;
$$;
