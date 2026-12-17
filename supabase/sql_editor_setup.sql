-- FreeFlow Combined SQL Setup (for Supabase Dashboard SQL Editor)
-- Generated from supabase/migrations/20261217000001..20261217000012

-- === 20261217000001_init_extensions.sql ===
-- 001_init_extensions.sql
-- Enable spatial indexing (PostGIS) and UUID generation for FreeFlow.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- === 20261217000002_reports.sql ===
-- 002_reports.sql
-- Core user profiles, civic reports, user live locations, and critical zones (hospitals).

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'officer', 'shop')),
  home_area text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  image_hash text,
  geom geography(Point, 4326) NOT NULL,
  gps_accuracy double precision DEFAULT 20 CHECK (gps_accuracy > 0 AND gps_accuracy <= 100),
  category text NOT NULL,
  type text NOT NULL CHECK (type IN ('blockage', 'cleanliness')),
  severity integer NOT NULL DEFAULT 3 CHECK (severity BETWEEN 1 AND 5),
  is_real boolean NOT NULL DEFAULT true,
  ai_description text,
  cluster_id uuid,
  priority double precision NOT NULL DEFAULT 0,
  road_factor double precision NOT NULL DEFAULT 1.0,
  department text NOT NULL DEFAULT 'Civic Maintenance',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'in_progress', 'resolved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  assigned_at timestamptz,
  resolved_at timestamptz,
  resolution_image_url text
);

CREATE TABLE IF NOT EXISTS public.user_locations (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  geom geography(Point, 4326) NOT NULL,
  heading_deg double precision,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.critical_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  zone_type text NOT NULL DEFAULT 'hospital' CHECK (zone_type IN ('hospital', 'school', 'fire_station')),
  geom geography(Point, 4326) NOT NULL,
  radius_m integer NOT NULL DEFAULT 300
);

-- GiST spatial indexes on every geom column
CREATE INDEX IF NOT EXISTS idx_reports_geom_gist ON public.reports USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_user_locations_geom_gist ON public.user_locations USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_critical_zones_geom_gist ON public.critical_zones USING GIST (geom);

-- Supporting operational indexes
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports (status);
CREATE INDEX IF NOT EXISTS idx_reports_cluster_id ON public.reports (cluster_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_image_hash ON public.reports (image_hash);

-- Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.critical_zones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.users;
CREATE POLICY "Users can read own profile" ON public.users
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
CREATE POLICY "Users can update own profile" ON public.users
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Public can view verified active/resolved reports" ON public.reports;
CREATE POLICY "Public can view verified active/resolved reports" ON public.reports
  FOR SELECT USING (is_real = true);

DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.reports;
CREATE POLICY "Authenticated users can submit reports" ON public.reports
  FOR INSERT WITH CHECK (auth.role() = 'authenticated' OR auth.role() = 'anon');

DROP POLICY IF EXISTS "Officers can update report assignment and resolution" ON public.reports;
CREATE POLICY "Officers can update report assignment and resolution" ON public.reports
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'officer'
    )
  );

DROP POLICY IF EXISTS "Users manage own live location" ON public.user_locations;
CREATE POLICY "Users manage own live location" ON public.user_locations
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public can read critical zones" ON public.critical_zones;
CREATE POLICY "Public can read critical zones" ON public.critical_zones
  FOR SELECT USING (true);

-- === 20261217000003_shops.sql ===
-- 003_shops.sql
-- Hyperlocal shop offers surfaced by proximity around user routes and cleaned areas.

CREATE TABLE IF NOT EXISTS public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  geom geography(Point, 4326) NOT NULL,
  offer text NOT NULL,
  radius_m integer NOT NULL DEFAULT 500 CHECK (radius_m > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shops_geom_gist ON public.shops USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_shops_active ON public.shops (active);

ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active shop offers" ON public.shops;
CREATE POLICY "Anyone can view active shop offers" ON public.shops
  FOR SELECT USING (active = true);

DROP POLICY IF EXISTS "Shop owners and officers can manage offers" ON public.shops;
CREATE POLICY "Shop owners and officers can manage offers" ON public.shops
  FOR ALL USING (
    auth.uid() = owner_id
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'officer'
    )
  );

-- === 20261217000004_functions_cluster_priority.sql ===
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

-- === 20261217000005_reports_view_and_storage.sql ===
-- 005_reports_view_and_storage.sql
-- Adds cluster_count, public.reports_view (lat/lng extraction), Realtime publication, and report-images storage policies.

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS sla_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS ai_source text,
  ADD COLUMN IF NOT EXISTS cluster_count integer NOT NULL DEFAULT 1;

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
  st_y(geom::geometry) AS lat,
  st_x(geom::geometry) AS lng
FROM public.reports
WHERE coalesce(is_real, true) = true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'reports'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read report-images'
  ) THEN
    CREATE POLICY "Public read report-images"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'report-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anyone can upload report-images'
  ) THEN
    CREATE POLICY "Anyone can upload report-images"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'report-images');
  END IF;
END $$;

-- === 20261217000006_alerts.sql ===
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

-- === 20261217000007_resolve.sql ===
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

-- === 20261217000008_hardening.sql ===
-- 008_hardening.sql
-- Enforces SHA-256 photo deduplication, rejected status support, and fast client rate-limit indexing.

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS image_hash text,
  ADD COLUMN IF NOT EXISTS client_id text,
  ADD COLUMN IF NOT EXISTS is_real boolean NOT NULL DEFAULT true;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_status_check
  CHECK (status IN ('open', 'assigned', 'in_progress', 'resolved', 'rejected'));

CREATE UNIQUE INDEX IF NOT EXISTS reports_image_hash_uidx
  ON public.reports (image_hash)
  WHERE image_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS reports_client_created_idx
  ON public.reports (client_id, created_at DESC);

-- === 20261217000009_shops_promo.sql ===
-- 009_shops_promo.sql
-- Ensures public.shops supports promo_code and offer_title alongside ShopOfferCard proximity offers.

CREATE TABLE IF NOT EXISTS public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  offer text NOT NULL DEFAULT '',
  offer_title text,
  promo_code text,
  radius_m integer NOT NULL DEFAULT 500,
  active boolean NOT NULL DEFAULT true,
  geom geography(point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS offer_title text,
  ADD COLUMN IF NOT EXISTS promo_code text;

ALTER TABLE public.shops
  ALTER COLUMN offer SET DEFAULT '';

-- === 20261217000010_ai_road_blocked.sql ===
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

-- === 20261217000011_demo_rls_and_anon_locations.sql ===
-- 20261217000011_demo_rls_and_anon_locations.sql
-- Enables anonymous UUID location sharing (useLocationSharing) and open hackathon RLS
-- so Admin Dashboard assignment/resolution and Storage resolution proofs work seamlessly.

ALTER TABLE public.user_locations
  DROP CONSTRAINT IF EXISTS user_locations_user_id_fkey;

ALTER TABLE public.reports
  ALTER COLUMN gps_accuracy DROP NOT NULL,
  ALTER COLUMN department SET DEFAULT 'Civic Maintenance',
  ALTER COLUMN severity SET DEFAULT 3;

-- Hackathon demo RLS (tighten with Firebase/Supabase Auth role checks for production)
DROP POLICY IF EXISTS "Public can view verified active/resolved reports" ON public.reports;
DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.reports;
DROP POLICY IF EXISTS "Officers can update report assignment and resolution" ON public.reports;
DROP POLICY IF EXISTS "Demo open read reports" ON public.reports;
DROP POLICY IF EXISTS "Demo open insert reports" ON public.reports;
DROP POLICY IF EXISTS "Demo open update reports" ON public.reports;

CREATE POLICY "Demo open read reports"
  ON public.reports FOR SELECT
  USING (true);

CREATE POLICY "Demo open insert reports"
  ON public.reports FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Demo open update reports"
  ON public.reports FOR UPDATE
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users manage own live location" ON public.user_locations;
DROP POLICY IF EXISTS "Demo open access user_locations" ON public.user_locations;
CREATE POLICY "Demo open access user_locations"
  ON public.user_locations FOR ALL
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anyone can update report-images'
  ) THEN
    CREATE POLICY "Anyone can update report-images"
      ON storage.objects FOR UPDATE
      USING (bucket_id = 'report-images');
  END IF;
END $$;

-- === 20261217000012_ecosystem.sql ===
-- 20261217000012_ecosystem.sql
-- Additive citizen rewards, municipal worker payout tracking, resolve payout marking,
-- local business shop tiers, nearest_shop_offer RPC, and unified reports_view.

-- 1. Citizen rewards & worker payout columns on public.reports
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS reward_points integer NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS worker_payout_inr integer NOT NULL DEFAULT 350,
  ADD COLUMN IF NOT EXISTS payout_status text NOT NULL DEFAULT 'pending';

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_payout_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_payout_status_check
  CHECK (payout_status IN ('pending', 'approved', 'paid'));

UPDATE public.reports
SET
  reward_points = CASE WHEN status = 'rejected' THEN 0 ELSE COALESCE(reward_points, 25) END,
  worker_payout_inr = CASE
    WHEN status = 'rejected' THEN 0
    ELSE COALESCE(worker_payout_inr, 200 + COALESCE(severity, 3) * 150)
  END,
  payout_status = CASE WHEN status = 'resolved' THEN 'paid' ELSE COALESCE(payout_status, 'pending') END
WHERE reward_points IS NULL OR worker_payout_inr IS NULL OR payout_status IS NULL;

-- Runs alphabetically AFTER 004 (trg_reports_cluster_priority) & 010 (trg_reports_road_blocked_sla)
CREATE OR REPLACE FUNCTION public.reports_ecosystem_rewards_fn()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'rejected' THEN
    NEW.reward_points := 0;
    NEW.worker_payout_inr := 0;
  ELSE
    NEW.reward_points := COALESCE(NEW.reward_points, 25);
    NEW.worker_payout_inr := COALESCE(
      NEW.worker_payout_inr,
      200 + (COALESCE(NEW.severity, 3) * 150)
    );
  END IF;

  IF NEW.payout_status IS NULL THEN
    NEW.payout_status := CASE WHEN NEW.status = 'resolved' THEN 'paid' ELSE 'pending' END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_z_ecosystem_rewards ON public.reports;
CREATE TRIGGER trg_reports_z_ecosystem_rewards
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.reports_ecosystem_rewards_fn();

-- 2. Upgrade resolve_report RPC to mark worker payout as 'paid'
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
    resolution_image_url = coalesce(p_after_url, resolution_image_url),
    payout_status = 'paid'
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report % not found', p_id;
  END IF;

  RETURN v_row;
END;
$$;

-- 3. Extend public.shops for small-to-big local business promotions
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS offer_title text,
  ADD COLUMN IF NOT EXISTS promo_code text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'cafe',
  ADD COLUMN IF NOT EXISTS business_size text NOT NULL DEFAULT 'small',
  ADD COLUMN IF NOT EXISTS radius_m integer NOT NULL DEFAULT 1200,
  ADD COLUMN IF NOT EXISTS ad_tier text NOT NULL DEFAULT 'promoted',
  ADD COLUMN IF NOT EXISTS price_inr integer NOT NULL DEFAULT 299,
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

ALTER TABLE public.shops DROP CONSTRAINT IF EXISTS shops_business_size_check;
ALTER TABLE public.shops
  ADD CONSTRAINT shops_business_size_check
  CHECK (business_size IN ('small', 'medium', 'enterprise'));

ALTER TABLE public.shops DROP CONSTRAINT IF EXISTS shops_ad_tier_check;
ALTER TABLE public.shops
  ADD CONSTRAINT shops_ad_tier_check
  CHECK (ad_tier IN ('free', 'promoted', 'enterprise'));

UPDATE public.shops
SET
  offer_title = COALESCE(NULLIF(offer_title, ''), offer, 'Special commuter offer'),
  promo_code = COALESCE(NULLIF(promo_code, ''), 'FLOW15')
WHERE offer_title IS NULL OR promo_code IS NULL;

DROP POLICY IF EXISTS "Anyone can view active shop offers" ON public.shops;
CREATE POLICY "Anyone can view active shop offers"
  ON public.shops FOR SELECT
  USING (active = true);

DROP POLICY IF EXISTS "Demo open insert shop offers" ON public.shops;
CREATE POLICY "Demo open insert shop offers"
  ON public.shops FOR INSERT
  WITH CHECK (true);

DROP VIEW IF EXISTS public.shops_view;
CREATE VIEW public.shops_view AS
SELECT
  id,
  name,
  COALESCE(NULLIF(offer_title, ''), offer) AS offer_title,
  COALESCE(NULLIF(offer, ''), offer_title) AS offer,
  COALESCE(NULLIF(promo_code, ''), 'FLOW15') AS promo_code,
  category,
  business_size,
  radius_m,
  ad_tier,
  price_inr,
  active,
  created_at,
  ST_Y(geom::geometry) AS lat,
  ST_X(geom::geometry) AS lng
FROM public.shops;

CREATE OR REPLACE FUNCTION public.nearest_shop_offer(
  p_lat double precision,
  p_lng double precision
)
RETURNS TABLE (
  id uuid,
  name text,
  offer_title text,
  offer text,
  promo_code text,
  category text,
  business_size text,
  radius_m integer,
  ad_tier text,
  price_inr integer,
  lat double precision,
  lng double precision,
  distance_m double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    s.id,
    s.name,
    COALESCE(NULLIF(s.offer_title, ''), s.offer) AS offer_title,
    COALESCE(NULLIF(s.offer, ''), s.offer_title) AS offer,
    COALESCE(NULLIF(s.promo_code, ''), 'FLOW15') AS promo_code,
    s.category,
    s.business_size,
    s.radius_m,
    s.ad_tier,
    s.price_inr,
    ST_Y(s.geom::geometry) AS lat,
    ST_X(s.geom::geometry) AS lng,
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
  ORDER BY distance_m ASC
  LIMIT 1;
$$;

-- 4. Refresh reports_view preserving all fields from 004, 007, 008, 010, and 012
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
