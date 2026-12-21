-- Sidebarr — auth wiring for Supabase
--
-- Run this AFTER schema.sql + dev-policies.sql, once Email auth is enabled.
-- It (1) auto-creates a profile row for every new authenticated user, and
-- (2) grants the write policies so Connect / RSVP persist under RLS.

-- ---------------------------------------------------------------------------
-- 1. Auto-create a profile on signup (keyed to auth.users.id)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer            -- runs as owner, so it bypasses RLS to insert
set search_path = public
as $$
declare
  provider_value auth_provider;
begin
  -- Null-safe name: metadata name → email local-part → 'New member'.
  -- (Anonymous users have no email, so we must guarantee a non-null name.)
  provider_value := case new.raw_app_meta_data->>'provider'
    when 'google' then 'google'::auth_provider
    when 'github' then 'github'::auth_provider
    when 'apple' then 'apple'::auth_provider
    when 'linkedin' then 'linkedin'::auth_provider
    when 'linkedin_oidc' then 'linkedin'::auth_provider
    when 'email' then 'email'::auth_provider
    else 'email'::auth_provider
  end;
  insert into public.profiles (id, name, email, provider, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New member'
    ),
    new.email,
    provider_value,
    nullif(coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Authenticated READ policies
-- ---------------------------------------------------------------------------
-- The dev policies grant read to the `anon` role, but a signed-in user (incl.
-- anonymous/guest sessions) is the `authenticated` role — so it needs its own
-- read policies or it sees nothing.
drop policy if exists "auth read profiles" on profiles;
create policy "auth read profiles" on profiles
  for select to authenticated using (true);

drop policy if exists "auth read connections" on connections;
create policy "auth read connections" on connections
  for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists "auth read events" on events;
create policy "auth read events" on events
  for select to authenticated using (true);

drop policy if exists "auth read event_attendees" on event_attendees;
create policy "auth read event_attendees" on event_attendees
  for select to authenticated using (true);

drop policy if exists "auth read interests" on interests;
create policy "auth read interests" on interests
  for select to authenticated using (true);

-- Let a user edit their own profile (onboarding interests, etc.).
drop policy if exists "auth update own profile" on profiles;
create policy "auth update own profile" on profiles
  for update to authenticated using (id = auth.uid());

-- Create the profile row if the signup trigger didn't (needed before posting,
-- since feed_posts.author_id references profiles.id).
drop policy if exists "insert own profile" on profiles;
create policy "insert own profile" on profiles
  for insert to authenticated with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Authenticated write policies (Connect / RSVP persist)
-- ---------------------------------------------------------------------------
-- Send a connection request (you must be the requester).
drop policy if exists "insert own connections" on connections;
create policy "insert own connections" on connections
  for insert to authenticated with check (requester_id = auth.uid());

-- Accept/decline or cancel a connection you're part of.
drop policy if exists "update connections you are in" on connections;
create policy "update connections you are in" on connections
  for update to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());

-- RSVP to / un-RSVP from an event (only your own attendance row).
drop policy if exists "insert own rsvp" on event_attendees;
create policy "insert own rsvp" on event_attendees
  for insert to authenticated with check (profile_id = auth.uid());

drop policy if exists "delete own rsvp" on event_attendees;
create policy "delete own rsvp" on event_attendees
  for delete to authenticated using (profile_id = auth.uid());
