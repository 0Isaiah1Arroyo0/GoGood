-- Joining a household now requires a real invite.
--
-- Before: the INSERT policy on household_members only checked user_id = auth.uid(),
-- so any signed-in user could add themselves to any household whose id they knew.
-- Also, the invitee UPDATE policy on household_invites let the invitee change any
-- column of their invite (including household_id), which could redirect an invite.
--
-- After:
--   * Owners can still add themselves to a household they own (creating a household).
--   * Everyone else joins through accept_household_invite(), which checks the invite
--     (by code, or by id + matching email), its expiry, and that it is unused, then
--     adds the member and marks the invite used in one step.
--   * Invitees can no longer UPDATE invites directly.
--   * transfer_household_ownership() only lets the current owner transfer.

-- ── household_members INSERT: owners adding themselves only ────────────────
DROP POLICY IF EXISTS "User can join a household (accept invite)" ON public.household_members;
DROP POLICY IF EXISTS "Owner can add themselves to their household" ON public.household_members;
CREATE POLICY "Owner can add themselves to their household"
  ON public.household_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND EXISTS (
      SELECT 1 FROM public.households h
       WHERE h.id = household_id AND h.owner_id = auth.uid()
    )
  );

-- ── household_invites UPDATE: no direct updates (the function marks them used) ─
DROP POLICY IF EXISTS "Invitee can accept their invite" ON public.household_invites;

-- ── Accepting an invite ────────────────────────────────────────────────────
-- Pass p_token (a code someone shared) or p_invite_id (an invite sent to your email).
-- Returns the household id and name. Raises an error with a readable code otherwise.
CREATE OR REPLACE FUNCTION public.accept_household_invite(
  p_token     uuid DEFAULT NULL,
  p_invite_id uuid DEFAULT NULL
) RETURNS TABLE (household_id uuid, household_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_email  text := lower(coalesce(auth.email(), ''));
  v_invite public.household_invites%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_signed_in';
  END IF;
  IF p_token IS NULL AND p_invite_id IS NULL THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  IF p_token IS NOT NULL THEN
    SELECT * INTO v_invite FROM public.household_invites i
     WHERE i.token = p_token AND i.accepted_at IS NULL
     FOR UPDATE;
  ELSE
    -- An invite picked from "invites sent to me" must be for this account's email
    SELECT * INTO v_invite FROM public.household_invites i
     WHERE i.id = p_invite_id AND i.accepted_at IS NULL
       AND lower(i.invited_email) = v_email
     FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;
  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'invite_expired';
  END IF;
  IF EXISTS (SELECT 1 FROM public.household_members m WHERE m.user_id = v_uid) THEN
    RAISE EXCEPTION 'already_in_household';
  END IF;

  -- The two-people trigger still runs on this insert and raises household_full
  INSERT INTO public.household_members (household_id, user_id, email, role)
  VALUES (v_invite.household_id, v_uid, v_email, 'member');

  UPDATE public.household_invites SET accepted_at = now() WHERE id = v_invite.id;

  RETURN QUERY
    SELECT h.id, h.name FROM public.households h WHERE h.id = v_invite.household_id;
END $$;

REVOKE ALL ON FUNCTION public.accept_household_invite(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_household_invite(uuid, uuid) TO authenticated;

-- ── Ownership transfer: only the current owner, to a current member ────────
CREATE OR REPLACE FUNCTION public.transfer_household_ownership(
  p_household_id uuid,
  p_from_user_id uuid,
  p_to_user_id   uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_from_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.households WHERE id = p_household_id AND owner_id = auth.uid()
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
   WHERE household_id = p_household_id AND user_id = auth.uid();
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.transfer_household_ownership(uuid, uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transfer_household_ownership(uuid, uuid, uuid) TO authenticated;
