-- Verifies spatial clustering (<= 100 m within 2 hours), priority multiplication,
-- department assignment, SLA deadlines, and lat/lng extraction via reports_view.
-- Wrapped in BEGIN / ROLLBACK so running in the Supabase SQL Editor leaves no test rows.

BEGIN;

-- 3 nearby 'tree' reports within ~30 m (Bengaluru MG Road area)
INSERT INTO public.reports (image_url, gps_accuracy, geom, category, type, severity, ai_source)
VALUES
  ('https://example.com/tree-1.jpg', 12, ST_GeogFromText('SRID=4326;POINT(77.6066 12.9756)'), 'tree', 'blockage', 4, 'mock'),
  ('https://example.com/tree-2.jpg', 14, ST_GeogFromText('SRID=4326;POINT(77.6068 12.9757)'), 'tree', 'blockage', 4, 'mock'),
  ('https://example.com/tree-3.jpg', 10, ST_GeogFromText('SRID=4326;POINT(77.6067 12.9758)'), 'tree', 'blockage', 5, 'mock');

-- 1 far-away 'tree' report (> 2 km away)
INSERT INTO public.reports (image_url, gps_accuracy, geom, category, type, severity, ai_source)
VALUES
  ('https://example.com/tree-far.jpg', 15, ST_GeogFromText('SRID=4326;POINT(77.6300 12.9900)'), 'tree', 'blockage', 3, 'mock');

-- Verify: 3 nearby rows share cluster_id with cluster_count = 3 and priority = severity * 4;
-- far-away row has cluster_count = 1 and priority = 3 * 2 = 6.
SELECT
  id,
  category,
  severity,
  department,
  cluster_id,
  cluster_count,
  priority,
  sla_due_at,
  ai_source,
  lat,
  lng
FROM public.reports_view
ORDER BY created_at DESC
LIMIT 4;

ROLLBACK;
