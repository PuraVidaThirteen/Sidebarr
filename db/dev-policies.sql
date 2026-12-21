-- Sidebarr — DEV-ONLY policies
--
-- While login is still mocked, the app talks to Supabase as the ANONYMOUS role.
-- Your production policies only allow the `authenticated` role, so anonymous
-- reads return nothing. This grants read-only access to the `anon` role so you
-- can develop against real data before wiring real auth.
--
-- ⚠️  REMOVE THESE (and rely on the authenticated policies in schema.sql) the
-- moment real sign-in is live. They are read-only, but they expose all rows to
-- anyone with the anon key.

-- Ensure RLS is on everywhere (so nothing is silently wide-open), then allow
-- anonymous SELECT on the read surfaces the app needs.
alter table events           enable row level security;
alter table event_attendees  enable row level security;
alter table interests        enable row level security;

-- Never grant anon read on profiles, connections or event_attendees: it shows who
-- members are, who they know and where they will be to anyone with the app's public
-- key. Removed 2026-12-19.
drop policy if exists "dev anon read profiles" on profiles;
drop policy if exists "dev anon read connections" on connections;
drop policy if exists "dev anon read event_attendees" on event_attendees;

create policy "dev anon read events"          on events          for select to anon using (true);
create policy "dev anon read interests"       on interests       for select to anon using (true);

-- Note: writes (Connect / RSVP) stay client-side for now and are not granted to
-- anon. They persist once real auth is in and we add authenticated write
-- policies keyed to auth.uid().
