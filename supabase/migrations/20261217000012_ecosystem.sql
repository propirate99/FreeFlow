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
