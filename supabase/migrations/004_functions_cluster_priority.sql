-- 004_functions_cluster_priority.sql
-- Department routing, 100m/2h spatial clustering, hospital-aware priority scoring, and nearby RPCs.

CREATE OR REPLACE FUNCTION public.department_for_category(p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE lower(trim(p_category))
    WHEN 'drainage' THEN 'Sanitation'
    WHEN 'waste' THEN 'Sanitation'
    WHEN 'fallen_tree' THEN 'Parks/Horticulture'
    WHEN 'accident' THEN 'Traffic police'
    WHEN 'construction' THEN 'Public works'
    WHEN 'event' THEN 'Police permissions'
    WHEN 'festival' THEN 'Police permissions'
    WHEN 'property_damage' THEN 'Civic maintenance'
    ELSE 'Civic maintenance'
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
  -- Auto-assign owning municipal department if omitted
  IF NEW.department IS NULL OR trim(NEW.department) = '' THEN
    NEW.department := public.department_for_category(NEW.category);
  END IF;

  -- Check if an active cluster of the same type exists within 100m in the last 2 hours
  SELECT r.cluster_id
    INTO v_existing_cluster_id
  FROM public.reports r
  WHERE r.type = NEW.type
    AND r.status <> 'rejected'
    AND r.created_at >= (now() - interval '2 hours')
    AND ST_DWithin(r.geom, NEW.geom, 100)
    AND r.cluster_id IS NOT NULL
  ORDER BY r.created_at ASC
  LIMIT 1;

  NEW.cluster_id := COALESCE(v_existing_cluster_id, gen_random_uuid());

  SELECT count(*)::integer
    INTO v_cluster_count
  FROM public.reports r
  WHERE r.cluster_id = NEW.cluster_id
    AND r.status <> 'rejected';

  SELECT EXISTS (
    SELECT 1
    FROM public.critical_zones cz
    WHERE cz.zone_type = 'hospital'
      AND ST_DWithin(cz.geom, NEW.geom, cz.radius_m)
  ) INTO v_near_hospital;

  v_priority := public.compute_report_priority(
    NEW.severity,
    v_cluster_count + 1,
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
