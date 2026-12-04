-- The host's own event write-up. Run after schema.sql. Safe to re-run.

alter table public.events
  add column if not exists description text;
