-- Let the delete-account edge function (service role) hand off household
-- ownership. 20261127_household_join_rpc.sql locked the RPC to the signed-in
-- owner, which also blocked service-role calls (auth.uid() is NULL there),
-- so deleting an account that owned a shared household always failed.
--
-- Signed-in users: must be the current owner (p_from_user_id = auth.uid()).
-- Service role:    trusted to act for p_from_user_id, who must still be owner.

CREATE OR REPLACE FUNCTION public.transfer_household_ownership(
  p_household_id uuid,
  p_from_user_id uuid,
  p_to_user_id   uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from uuid;
BEGIN
  IF auth.role() = 'service_role' THEN
    v_from := p_from_user_id;
  ELSIF auth.uid() IS NOT NULL AND p_from_user_id = auth.uid() THEN
    v_from := auth.uid();
  ELSE
    RETURN false;
  END IF;

  IF v_from IS NULL OR v_from = p_to_user_id THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.households WHERE id = p_household_id AND owner_id = v_from
  ) THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.household_members
     WHERE household_id = p_household_id AND user_id = p_to_user_id
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.households SET owner_id = p_to_user_id WHERE id = p_household_id;
  UPDATE public.household_members SET role = 'owner'
   WHERE household_id = p_household_id AND user_id = p_to_user_id;
  UPDATE public.household_members SET role = 'member'
   WHERE household_id = p_household_id AND user_id = v_from;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.transfer_household_ownership(uuid, uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transfer_household_ownership(uuid, uuid, uuid) TO authenticated, service_role;
