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
