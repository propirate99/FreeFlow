-- 006_alerts.sql
-- Adds live location heading tracking and PostGIS proximity RPCs for 1 km / heading alerts.

CREATE TABLE IF NOT EXISTS public.user_locations (
  user_id uuid PRIMARY KEY,
  geom geography(point, 4326) NOT NULL,
  heading double precision,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_locations
  ADD COLUMN IF NOT EXISTS heading double precision;

CREATE INDEX IF NOT EXISTS user_locations_geom_idx
  ON public.user_locations USING GIST (geom);

CREATE OR REPLACE FUNCTION public.upsert_location(
  p_user uuid,
  p_lat double precision,
  p_lng double precision,
  p_heading double precision DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.user_locations (user_id, geom, heading, updated_at)
  VALUES (
    p_user,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    p_heading,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    geom = EXCLUDED.geom,
    heading = EXCLUDED.heading,
    updated_at = now();
END;
$$;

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
  WHERE r.status <> 'resolved'
    AND r.status <> 'rejected'
    AND ST_DWithin(
      r.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_m
    )
  ORDER BY distance_m ASC;
$$;

CREATE OR REPLACE FUNCTION public.users_near_point(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision DEFAULT 1000
)
RETURNS TABLE (
  user_id uuid,
  heading double precision,
  distance_m double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    u.user_id,
    coalesce(u.heading, u.heading_deg) AS heading,
    ST_Distance(
      u.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    ) AS distance_m
  FROM public.user_locations u
  WHERE u.updated_at >= now() - interval '15 minutes'
    AND ST_DWithin(
      u.geom,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_m
    );
$$;
