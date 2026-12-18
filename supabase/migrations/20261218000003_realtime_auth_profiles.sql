-- 20261218000003_realtime_auth_profiles.sql
-- Real-time citizen profiles linked to auth.users, timed user_sessions tracking,
-- live session heartbeat RPC, reports.user_id FK alignment, and reward sync.

-- 1. Real user profiles linked 1:1 with Supabase auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  avatar_initials text NOT NULL DEFAULT 'FF',
  provider text NOT NULL DEFAULT 'email',
  reward_points integer NOT NULL DEFAULT 0,
  verified_reports_count integer NOT NULL DEFAULT 0,
  total_active_seconds integer NOT NULL DEFAULT 0,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Track timed user sessions in DB
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  duration_seconds integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS user_sessions_user_idx
  ON public.user_sessions (user_id, started_at DESC);

-- 3. Align reports.user_id directly to auth.users(id) so real Supabase Auth signups can submit reports
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS user_id uuid;

ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_user_id_fkey;

ALTER TABLE public.reports
  ADD CONSTRAINT reports_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 4. Auto-create/refresh profile row whenever a real user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, 'Citizen'), '@', 1), ''),
    'Citizen'
  );
  v_initials text := upper(left(regexp_replace(v_name, '[^a-zA-Z]', '', 'g'), 2));
BEGIN
  IF length(v_initials) = 0 THEN
    v_initials := 'FF';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_initials, provider)
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    v_initials,
    COALESCE(NEW.raw_app_meta_data ->> 'provider', 'email')
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    provider = EXCLUDED.provider,
    last_seen_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- Backfill any pre-existing auth.users rows cleanly
INSERT INTO public.profiles (id, email, full_name, avatar_initials, provider)
SELECT
  u.id,
  u.email,
  COALESCE(
    NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(u.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(u.email, 'Citizen'), '@', 1), ''),
    'Citizen'
  ),
  CASE
    WHEN length(regexp_replace(
      COALESCE(
        NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(trim(u.raw_user_meta_data ->> 'name'), ''),
        NULLIF(split_part(COALESCE(u.email, 'Citizen'), '@', 1), ''),
        'FF'
      ),
      '[^a-zA-Z]',
      '',
      'g'
    )) >= 1
    THEN upper(left(regexp_replace(
      COALESCE(
        NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(trim(u.raw_user_meta_data ->> 'name'), ''),
        NULLIF(split_part(COALESCE(u.email, 'Citizen'), '@', 1), ''),
        'FF'
      ),
      '[^a-zA-Z]',
      '',
      'g'
    ), 2))
    ELSE 'FF'
  END,
  COALESCE(u.raw_app_meta_data ->> 'provider', 'email')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 5. Award reward points & verified count on public.profiles when a user's report finishes AI verification
CREATE OR REPLACE FUNCTION public.sync_profile_rewards_on_verified_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL
     AND NEW.status <> 'rejected'
     AND NEW.ai_status = 'completed'
     AND (TG_OP = 'INSERT' OR COALESCE(OLD.ai_status, '') <> 'completed')
  THEN
    UPDATE public.profiles
    SET
      reward_points = reward_points + GREATEST(0, COALESCE(NEW.reward_points, 25)),
      verified_reports_count = verified_reports_count + 1,
      last_seen_at = now()
    WHERE id = NEW.user_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_sync_profile_rewards ON public.reports;
CREATE TRIGGER trg_reports_sync_profile_rewards
  AFTER INSERT OR UPDATE OF ai_status, status ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_rewards_on_verified_report();

-- 6. RPC: Record live time usage heartbeat (called every 30s while signed in)
CREATE OR REPLACE FUNCTION public.record_session_heartbeat(
  p_session_id uuid,
  p_delta_seconds integer DEFAULT 30
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_safe_delta integer := greatest(0, least(120, coalesce(p_delta_seconds, 30)));
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_sessions (id, user_id, started_at, last_active_at, duration_seconds)
  VALUES (p_session_id, v_uid, now(), now(), v_safe_delta)
  ON CONFLICT (id) DO UPDATE
  SET
    last_active_at = now(),
    duration_seconds = public.user_sessions.duration_seconds + v_safe_delta;

  UPDATE public.profiles
  SET
    total_active_seconds = total_active_seconds + v_safe_delta,
    last_seen_at = now()
  WHERE id = v_uid;
END;
$$;

-- 7. Allow authenticated users to upsert/read their own profile fallback safely
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read own profile" ON public.profiles;
CREATE POLICY "Read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Insert own profile" ON public.profiles;
CREATE POLICY "Insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Update own profile" ON public.profiles;
CREATE POLICY "Update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Read own sessions" ON public.user_sessions;
CREATE POLICY "Read own sessions"
  ON public.user_sessions FOR SELECT
  USING (auth.uid() = user_id);

-- 8. Enable Realtime on profiles so points & usage sync live across tabs
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END;
$$;
