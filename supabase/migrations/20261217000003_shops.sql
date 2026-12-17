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
