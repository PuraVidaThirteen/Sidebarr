-- Sidebarr — profile settings (discoverability + notification prefs)
-- Run after schema.sql. Existing rows default to discoverable + all notifs on.

alter table profiles
  add column if not exists discoverable boolean not null default true;

alter table profiles
  add column if not exists notif_prefs jsonb not null
  default '{"connection_requests": true, "messages": true, "events": true}'::jsonb;
