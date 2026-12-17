-- 004_functions_cluster_priority.sql
-- Idempotent department routing, SLA deadlines, 100m/2h spatial clustering, hospital-aware priority scoring, reports_view, and nearby RPCs.

CREATE EXTENSION IF NOT EXISTS postgis;

-- 1) Add additive SLA, cluster, and AI provenance columns safely
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS sla_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS cluster_id uuid,
  ADD COLUMN IF NOT EXISTS ai_source text,
  ADD COLUMN IF NOT EXISTS cluster_count integer NOT NULL DEFAULT 1;

-- 2) Department lookup helpers (preserving department_for_category for existing callers + department_for)
CREATE OR REPLACE FUNCTION public.department_for(p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE lower(trim(coalesce(p_category, '')))
    WHEN 'drainage'        THEN 'Sanitation'
    WHEN 'waste'           THEN 'Sanitation'
    WHEN 'tree'            THEN 'Parks'
    WHEN 'fallen_tree'     THEN 'Parks'
    WHEN 'accident'        THEN 'Traffic Police'
    WHEN 'construction'    THEN 'Public Works'
    WHEN 'event'           THEN 'Police'
    WHEN 'festival'        THEN 'Police'
    WHEN 'damage'          THEN 'Civic Maintenance'
    WHEN 'property_damage' THEN 'Civic Maintenance'
    ELSE 'Civic Maintenance'
  END;
$$;

CREATE OR REPLACE FUNCTION public.department_for_category(p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE lower(trim(coalesce(p_category, '')))
    WHEN 'drainage' THEN 'Sanitation'
    WHEN 'waste' THEN 'Sanitation'
    WHEN 'tree' THEN 'Parks/Horticulture'
    WHEN 'fallen_tree' THEN 'Parks/Horticulture'
    WHEN 'accident' THEN 'Traffic police'
    WHEN 'construction' THEN 'Public works'
    WHEN 'event' THEN 'Police permissions'
    WHEN 'festival' THEN 'Police permissions'
    WHEN 'damage' THEN 'Civic maintenance'
    WHEN 'property_damage' THEN 'Civic maintenance'
    ELSE 'Civic maintenance'
  END;
$$;

-- 3) SLA hours lookup by severity (5 -> 2h, 4 -> 6h, 3 -> 12h, 2 -> 24h, else 48h)
CREATE OR REPLACE FUNCTION public.sla_hours(p_severity int)
RETURNS int
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_severity
    WHEN 5 THEN 2
    WHEN 4 THEN 6
    WHEN 3 THEN 12
    WHEN 2 THEN 24
    ELSE 48
  END;
$$;

CREATE OR REPLACE FUNCTION public.compute_report_priority(
  p_severity integer,
  p_cluster_count integer,
  p_road_factor double precision,
  p_near_hospital boolean
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    p_severity::double precision
    * (1 + GREATEST(p_cluster_count, 0))::double precision
    * COALESCE(p_road_factor, 1.0)
    * (CASE WHEN p_near_hospital THEN 1.5 ELSE 1.0 END);
$$;

-- 4) BEFORE INSERT trigger: set created_at, department, and sla_due_at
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
BEGIN
  IF NEW.created_at IS NULL THEN
    NEW.created_at := now();
  END IF;

  -- Auto-assign owning municipal department if omitted
  IF NEW.department IS NULL OR trim(NEW.department) = '' THEN
    NEW.department := public.department_for(NEW.category);
  END IF;

  -- Set SLA deadline from severity at insert time
  IF NEW.sla_due_at IS NULL THEN
    NEW.sla_due_at := NEW.created_at + make_interval(hours => public.sla_hours(coalesce(NEW.severity, 1)));
  END IF;

  -- Reuse existing active cluster of same category within 100m & 2 hours
  SELECT r.cluster_id
    INTO v_existing_cluster_id
  FROM public.reports r
  WHERE r.category = NEW.category
    AND r.status NOT IN ('resolved', 'rejected')
    AND r.geom IS NOT NULL
    AND r.created_at >= (NEW.created_at - interval '2 hours')
    AND r.created_at <= (NEW.created_at + interval '2 hours')
    AND ST_DWithin(r.geom, NEW.geom, 100)
    AND r.cluster_id IS NOT NULL
  ORDER BY r.created_at ASC
  LIMIT 1;

  NEW.cluster_id := COALESCE(v_existing_cluster_id, gen_random_uuid());

  SELECT count(*)::integer
    INTO v_cluster_count
  FROM public.reports r
  WHERE r.cluster_id = NEW.cluster_id
    AND r.status NOT IN ('resolved', 'rejected');

  NEW.cluster_count := GREATEST(1, v_cluster_count + 1);

  SELECT EXISTS (
    SELECT 1
    FROM public.critical_zones cz
    WHERE cz.zone_type = 'hospital'
      AND ST_DWithin(cz.geom, NEW.geom, cz.radius_m)
  ) INTO v_near_hospital;

  v_priority := public.compute_report_priority(
    NEW.severity,
    NEW.cluster_count,
    NEW.road_factor,
    v_near_hospital
  );

  NEW.priority := v_priority;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_cluster_priority ON public.reports;
CREATE TRIGGER trg_reports_cluster_priority
BEFORE INSERT ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.apply_report_clustering_and_priority();

-- 5) AFTER INSERT trigger: synchronize shared cluster_id, cluster_count, and recomputed priority across all clustered siblings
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
  IF NEW.geom IS NULL OR NEW.status IN ('resolved', 'rejected') THEN
    UPDATE public.reports
    SET
      cluster_count = coalesce(cluster_count, 1),
      priority = coalesce(severity, 1) * (1 + coalesce(cluster_count, 1)) * coalesce(road_factor, 1.0)
    WHERE id = NEW.id;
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
    AND r.status NOT IN ('resolved', 'rejected')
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
        coalesce(r.severity, 1),
        v_cluster_count,
        r.road_factor,
        EXISTS (
          SELECT 1
          FROM public.critical_zones cz
          WHERE cz.zone_type = 'hospital'
            AND ST_DWithin(cz.geom, r.geom, cz.radius_m)
        )
      )
    WHERE r.id = ANY(v_matched_ids);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_after_insert_cluster ON public.reports;
CREATE TRIGGER trg_reports_after_insert_cluster
AFTER INSERT ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.reports_after_insert_cluster_fn();

-- 6) View exposing lat/lng plus cluster, SLA, and AI provenance fields
DROP VIEW IF EXISTS public.reports_view;
CREATE VIEW public.reports_view AS
SELECT
  id,
  image_url,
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

-- 7) Spatial & operational indexes
CREATE INDEX IF NOT EXISTS idx_reports_geom_gist
  ON public.reports USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_reports_status_created_at
  ON public.reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_category_status_created
  ON public.reports (category, status, created_at DESC);

CREATE OR REPLACE FUNCTION public.find_nearby_users(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision DEFAULT 1000
)
RETURNS TABLE (
  user_id uuid,
  heading_deg double precision,
  distance_m double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    ul.user_id,
    ul.heading_deg,
    ST_Distance(
      ul.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    ) AS distance_m
  FROM public.user_locations ul
  WHERE ST_DWithin(
    ul.geom,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    p_radius_m
  );
$$;

CREATE OR REPLACE FUNCTION public.find_nearby_shop_offers(
  p_lat double precision,
  p_lng double precision
)
RETURNS TABLE (
  id uuid,
  name text,
  offer text,
  radius_m integer,
  distance_m double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    s.id,
    s.name,
    s.offer,
    s.radius_m,
    ST_Distance(
      s.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    ) AS distance_m
  FROM public.shops s
  WHERE s.active = true
    AND ST_DWithin(
      s.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      s.radius_m
    )
  ORDER BY distance_m ASC;
$$;
