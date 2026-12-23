-- Supabase security check: these SECURITY DEFINER functions were callable as
-- RPCs by anyone (including signed-out users). They are trigger / event-trigger
-- functions and are never meant to be called directly. Postgres checks EXECUTE
-- only when a trigger is created, not when it fires, so revoking here does not
-- affect sign-up (handle_new_user), the two-person household limit, or RLS
-- auto-enable.
--
-- is_household_member(uuid) is left callable on purpose: RLS policies use it.

REVOKE EXECUTE ON FUNCTION public.handle_new_user()              FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.household_enforce_two_people() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()              FROM public, anon, authenticated;
