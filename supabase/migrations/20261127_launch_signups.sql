-- Launch list from gogoodapp.com: email or text sign-ups.
-- The website can add a row but nobody can read the list through the API
-- (no select grant, no select policy). Read it from the Supabase dashboard.

create table if not exists public.launch_signups (
  id           bigint generated always as identity primary key,
  email        text,
  phone        text,                 -- US numbers in +1XXXXXXXXXX form
  sms_consent  boolean not null default false,
  consent_text text,                 -- the exact wording the person agreed to
  created_at   timestamptz not null default now(),
  constraint launch_signups_one_contact check ((email is null) <> (phone is null)),
  constraint launch_signups_email_ok check (
    email is null or (length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  constraint launch_signups_phone_ok check (phone is null or phone ~ '^\+1[2-9][0-9]{9}$'),
  constraint launch_signups_sms_needs_consent check (phone is null or (sms_consent and consent_text is not null)),
  constraint launch_signups_consent_len check (consent_text is null or length(consent_text) <= 800)
);

create unique index if not exists launch_signups_email_key on public.launch_signups (lower(email)) where email is not null;
create unique index if not exists launch_signups_phone_key on public.launch_signups (phone) where phone is not null;

alter table public.launch_signups enable row level security;

revoke all on public.launch_signups from anon, authenticated;
grant insert (email, phone, sms_consent, consent_text) on public.launch_signups to anon, authenticated;

drop policy if exists "anyone can join the launch list" on public.launch_signups;
create policy "anyone can join the launch list" on public.launch_signups
  for insert to anon, authenticated with check (true);
