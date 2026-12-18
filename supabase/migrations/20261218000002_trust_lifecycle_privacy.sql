-- 20261218000002_trust_lifecycle_privacy.sql
-- Trust scoring, conservative AI schema, crowd confirmation/clearance votes,
-- category TTL auto-expiry, coarse location privacy RLS, and DPDP data deletion.

-- 1. Trust, confidence, lane extent, expiry & crowd-vote columns
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS confidence double precision NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS lanes_blocked text NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS extent text,
  ADD COLUMN IF NOT EXISTS likely_temporary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS needs_confirmation boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirm_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deny_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resolution_source text,
  ADD COLUMN IF NOT EXISTS tile_key text;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_lanes_blocked_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_lanes_blocked_check
  CHECK (lanes_blocked IN ('none', 'partial', 'full', 'unknown'));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_extent_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_extent_check
  CHECK (extent IN ('small', 'medium', 'large') OR extent IS NULL);

-- Backfill existing seeded/open reports cleanly so active demo pins remain trusted
UPDATE public.reports
SET
  confidence = CASE WHEN ai_status = 'completed' THEN GREATEST(confidence, 0.78) ELSE confidence END,
  lanes_blocked = CASE
    WHEN lanes_blocked <> 'unknown' THEN lanes_blocked
    WHEN road_blocked = true THEN 'full'
    ELSE 'none'
  END,
  verified = CASE WHEN verified = true OR cluster_count >= 2 OR ai_status = 'completed' THEN true ELSE false END,
  last_confirmed_at = COALESCE(last_confirmed_at, analyzed_at, created_at, now()),
  tile_key = COALESCE(
    tile_key,
    floor(ST_Y(geom::geometry) * 100)::integer::text || '_' || floor(ST_X(geom::geometry) * 100)::integer::text
  )
WHERE tile_key IS NULL OR last_confirmed_at IS NULL;

-- 2. Crowd vote table
CREATE TABLE IF NOT EXISTS public.report_votes (
  report_id uuid REFERENCES public.reports(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  vote text NOT NULL CHECK (vote IN ('still_there', 'cleared')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, client_id)
);

ALTER TABLE public.report_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo votes" ON public.report_votes;
DROP POLICY IF EXISTS "Public insert/update own vote" ON public.report_votes;
CREATE POLICY "Public insert/update own vote"
  ON public.report_votes FOR ALL
  USING (true)
  WITH CHECK (true);

-- 3. Speed & coarse ~100m rounding on user_locations
ALTER TABLE public.user_locations
  ADD COLUMN IF NOT EXISTS speed double precision;

DROP FUNCTION IF EXISTS public.upsert_location(uuid, double precision, double precision, double precision);
CREATE OR REPLACE FUNCTION public.upsert_location(
  p_user uuid,
  p_lat double precision,
  p_lng double precision,
  p_heading double precision DEFAULT NULL,
  p_speed double precision DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_lat double precision := round(p_lat::numeric, 3)::double precision;
  v_lng double precision := round(p_lng::numeric, 3)::double precision;
BEGIN
  INSERT INTO public.user_locations (user_id, geom, heading, speed, updated_at)
  VALUES (
    p_user,
    ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography,
    p_heading,
    p_speed,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    geom = EXCLUDED.geom,
    heading = EXCLUDED.heading,
    speed = EXCLUDED.speed,
    updated_at = now();
END;
$$;

-- 4. Push subscriptions & route watches tables + privacy RLS
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  client_id text PRIMARY KEY,
  subscription jsonb NOT NULL,
  geom geography(point, 4326),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.route_watches (
  client_id text PRIMARY KEY,
  polyline jsonb NOT NULL,
  active_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_watches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Demo open access user_locations" ON public.user_locations;
DROP POLICY IF EXISTS "Block public select user_locations" ON public.user_locations;
CREATE POLICY "Block public select user_locations"
  ON public.user_locations FOR SELECT USING (false);

DROP POLICY IF EXISTS "Block public select push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow upsert push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow update push_subscriptions" ON public.push_subscriptions;
CREATE POLICY "Block public select push_subscriptions"
  ON public.push_subscriptions FOR SELECT USING (false);
CREATE POLICY "Allow upsert push_subscriptions"
  ON public.push_subscriptions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update push_subscriptions"
  ON public.push_subscriptions FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Block public select route_watches" ON public.route_watches;
DROP POLICY IF EXISTS "Allow insert route_watches" ON public.route_watches;
DROP POLICY IF EXISTS "Allow update route_watches" ON public.route_watches;
CREATE POLICY "Block public select route_watches"
  ON public.route_watches FOR SELECT USING (false);
CREATE POLICY "Allow insert route_watches"
  ON public.route_watches FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update route_watches"
  ON public.route_watches FOR UPDATE USING (true) WITH CHECK (true);

-- 5. Category TTL & automatic expiry + tile_key trigger
CREATE OR REPLACE FUNCTION public.ttl_minutes(cat text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE cat
    WHEN 'event' THEN 60
    WHEN 'accident' THEN 45
    WHEN 'tree' THEN 180
    WHEN 'construction' THEN 480
    ELSE 2880
  END;
$$;

CREATE OR REPLACE FUNCTION public.reports_set_expiry_and_tile()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_lat double precision := ST_Y(NEW.geom::geometry);
  v_lng double precision := ST_X(NEW.geom::geometry);
BEGIN
  NEW.expires_at := COALESCE(
    NEW.expires_at,
    COALESCE(NEW.created_at, now()) + make_interval(mins => public.ttl_minutes(NEW.category))
  );
  NEW.last_confirmed_at := COALESCE(NEW.last_confirmed_at, COALESCE(NEW.created_at, now()));
  NEW.tile_key := floor(v_lat * 100)::integer::text || '_' || floor(v_lng * 100)::integer::text;
  IF COALESCE(NEW.cluster_count, 1) >= 2 THEN
    NEW.verified := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_expiry ON public.reports;
CREATE TRIGGER trg_reports_expiry
  BEFORE INSERT OR UPDATE OF category, geom, cluster_count ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.reports_set_expiry_and_tile();

-- 6. Crowd vote RPC ('still_there' | 'cleared')
CREATE OR REPLACE FUNCTION public.vote_report(
  p_id uuid,
  p_client text,
  p_vote text
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row public.reports;
BEGIN
  INSERT INTO public.report_votes (report_id, client_id, vote)
  VALUES (p_id, p_client, p_vote)
  ON CONFLICT (report_id, client_id) DO UPDATE
  SET vote = EXCLUDED.vote, created_at = now();

  UPDATE public.reports
  SET
    confirm_count = (SELECT count(*) FROM public.report_votes WHERE report_id = p_id AND vote = 'still_there'),
    deny_count    = (SELECT count(*) FROM public.report_votes WHERE report_id = p_id AND vote = 'cleared')
  WHERE id = p_id;

  UPDATE public.reports
  SET
    last_confirmed_at = CASE WHEN p_vote = 'still_there' THEN now() ELSE last_confirmed_at END,
    expires_at = CASE
      WHEN p_vote = 'still_there'
        THEN GREATEST(expires_at, now() + make_interval(mins => public.ttl_minutes(category) / 2))
      ELSE expires_at
    END,
    verified = (confirm_count >= 2 OR cluster_count >= 2),
    status = CASE WHEN deny_count >= 3 AND deny_count > confirm_count THEN 'resolved' ELSE status END,
    resolved_at = CASE
      WHEN deny_count >= 3 AND deny_count > confirm_count AND resolved_at IS NULL THEN now()
      ELSE resolved_at
    END,
    resolution_source = CASE
      WHEN deny_count >= 3 AND deny_count > confirm_count THEN 'crowd'
      ELSE resolution_source
    END
  WHERE id = p_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- 7. DPDP "Delete My Data" RPC
CREATE OR REPLACE FUNCTION public.delete_my_data(p_client_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.reports SET client_id = NULL WHERE client_id = p_client_id;
  DELETE FROM public.report_votes WHERE client_id = p_client_id;
  DELETE FROM public.push_subscriptions WHERE client_id = p_client_id;
  DELETE FROM public.route_watches WHERE client_id = p_client_id;
  DELETE FROM public.user_locations WHERE user_id::text = p_client_id;
END;
$$;

-- 8. Refresh reports_view exposing trust/vote/expiry fields (hiding client_id & image_hash)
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
  confidence,
  lanes_blocked,
  extent,
  likely_temporary,
  needs_confirmation,
  ai_description,
  ai_source,
  ai_status,
  user_hint_category,
  analyzed_at,
  notified_at,
  alert_radius_m,
  road_blocked,
  cluster_count,
  cluster_id,
  priority,
  department,
  status,
  sla_due_at,
  sla_deadline,
  expires_at,
  last_confirmed_at,
  confirm_count,
  deny_count,
  verified,
  resolution_source,
  tile_key,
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

-- 9. Scheduled auto-expiry & 10-minute location purge (safe if pg_cron disabled on free tier)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule(
    'expire-blockages',
    '* * * * *',
    $cron$UPDATE public.reports
      SET status = 'resolved', resolved_at = now(), resolution_source = 'expired'
      WHERE status IN ('open', 'assigned', 'in_progress')
        AND type = 'blockage'
        AND expires_at < now()$cron$
  );
  PERFORM cron.schedule(
    'purge-locations',
    '* * * * *',
    $cron$DELETE FROM public.user_locations WHERE updated_at < now() - interval '10 minutes'$cron$
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Skipped pg_cron schedule: %', SQLERRM;
END $$;
