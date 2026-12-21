-- Layered event sourcing: native create, URL import, host-connected calendars.
-- Run after schema.sql + events-discovery.sql. Idempotent / safe to re-run.
--
-- Luma/Eventbrite official APIs only list events you own. This layer lets
-- members create Sidebarr events, paste a public Luma/Eventbrite link, and
-- connect a public Luma calendar (re-ingested by ingest-events). The unofficial
-- Luma discover feed and the Google-events aggregator stay server-side.

alter table events add column if not exists url text;
alter table events add column if not exists created_by uuid references profiles (id) on delete set null;
alter table events alter column source type text using source::text;

create index if not exists events_created_by_idx on events (created_by);

-- Host-connected calendars. `handle` is a Luma calendar_api_id (cal-…) or an
-- Eventbrite organization id. `secret` is optional (Eventbrite private token,
-- or a Luma Plus key); never select it in the app.
create table if not exists event_calendars (
  id          uuid primary key default uuid_generate_v4(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  source      text not null check (source in ('luma', 'eventbrite')),
  label       text not null,
  handle      text not null,
  secret      text,
  created_at  timestamptz not null default now(),
  unique (profile_id, source, handle)
);

create index if not exists event_calendars_profile_idx on event_calendars (profile_id);

alter table event_calendars enable row level security;

drop policy if exists "read own event calendars" on event_calendars;
create policy "read own event calendars" on event_calendars
  for select to authenticated using (profile_id = auth.uid());

drop policy if exists "insert own event calendars" on event_calendars;
create policy "insert own event calendars" on event_calendars
  for insert to authenticated with check (profile_id = auth.uid());

drop policy if exists "delete own event calendars" on event_calendars;
create policy "delete own event calendars" on event_calendars
  for delete to authenticated using (profile_id = auth.uid());

drop policy if exists "update own event calendars" on event_calendars;
create policy "update own event calendars" on event_calendars
  for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- Members may create native Sidebarr events as themselves. Imported Luma /
-- Eventbrite rows are written by ingest-events (service role).
grant select, insert, update, delete on table event_calendars to authenticated;
grant insert, update on table events to authenticated;
drop policy if exists "insert own network events" on events;
create policy "insert own network events" on events
  for insert to authenticated
  with check (created_by = auth.uid() and source = 'network');

drop policy if exists "update own network events" on events;
create policy "update own network events" on events
  for update to authenticated
  using (created_by = auth.uid() and source = 'network');
