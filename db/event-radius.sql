-- Sidebarr — event search radius on the profile
-- Run after schema.sql / settings.sql. Existing rows default to 30 miles.

alter table profiles
  add column if not exists event_radius integer not null default 30;
