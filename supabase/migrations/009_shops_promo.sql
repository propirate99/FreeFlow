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
