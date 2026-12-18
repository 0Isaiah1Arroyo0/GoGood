-- Parts 1-4 of 20260601_household_robustness.sql, which never reached the live
-- database. Part 5 (transfer_household_ownership) is left out on purpose: the
-- safer version in 20261127_household_join_rpc.sql replaces it.

-- 1. Invites expire after 7 days
ALTER TABLE public.household_invites
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days');

-- 2. Lookups by code and by email
CREATE INDEX IF NOT EXISTS household_invites_token_idx ON public.household_invites(token);
CREATE INDEX IF NOT EXISTS household_invites_email_idx ON public.household_invites(invited_email);

-- 3. Keep only the newest pending invite per household + email
DELETE FROM public.household_invites a
USING public.household_invites b
WHERE a.accepted_at IS NULL
  AND b.accepted_at IS NULL
  AND a.household_id = b.household_id
  AND a.invited_email = b.invited_email
  AND a.created_at < b.created_at;

-- 4. One pending invite per email per household
CREATE UNIQUE INDEX IF NOT EXISTS household_invites_pending_unique
  ON public.household_invites(household_id, invited_email)
  WHERE accepted_at IS NULL;

-- Make the API see the new column right away
NOTIFY pgrst, 'reload schema';
