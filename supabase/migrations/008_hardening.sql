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
