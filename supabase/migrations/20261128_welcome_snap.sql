-- "Snap your food": every account gets one free photo scan of their fridge or
-- pantry when they start, even on the free plan, and it doesn't count toward the
-- monthly scan limit. One row = that account has used it.
-- Only the scan-receipt edge function (service role) can claim or give it back;
-- the app can only ask whether it's still available.

CREATE TABLE IF NOT EXISTS public.welcome_snaps (
  user_id  uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  used_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.welcome_snaps ENABLE ROW LEVEL SECURITY;
-- No policies: users can't read or write this table directly.

-- Claims the free snap. Returns true only the first time (the insert is atomic,
-- so two quick taps can't both get it).
CREATE OR REPLACE FUNCTION public.welcome_snap_claim(p_user uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.welcome_snaps (user_id) VALUES (p_user)
    ON CONFLICT (user_id) DO NOTHING;
  RETURN FOUND;
END $$;

-- Gives the free snap back when the scan failed (nothing found, unreadable image)
CREATE OR REPLACE FUNCTION public.welcome_snap_release(p_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.welcome_snaps WHERE user_id = p_user;
$$;

-- Whether the signed-in user still has their free snap
CREATE OR REPLACE FUNCTION public.welcome_snap_available()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.welcome_snaps WHERE user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.welcome_snap_claim(uuid)   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.welcome_snap_release(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_snap_claim(uuid)   TO service_role;
GRANT EXECUTE ON FUNCTION public.welcome_snap_release(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.welcome_snap_available() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.welcome_snap_available() TO authenticated;
