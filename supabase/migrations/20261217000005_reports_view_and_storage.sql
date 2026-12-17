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
