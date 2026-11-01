-- Experience, expertise, and an optional LinkedIn profile link.
-- Apply after schema.sql. Safe to re-run.

alter table public.profiles
  add column if not exists expertise text[] not null default '{}',
  add column if not exists experience jsonb not null default '[]'::jsonb,
  add column if not exists linkedin_url text;

create index if not exists profiles_expertise_idx on public.profiles using gin (expertise);
