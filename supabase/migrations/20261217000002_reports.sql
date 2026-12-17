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
