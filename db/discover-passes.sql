-- Permanent Discover skips. Run after schema.sql. Safe to re-run.
-- A skip stays on the account. The app can read and insert its own rows only.

create table if not exists public.discover_passes (
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  person_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, person_id),
  constraint no_self_pass check (owner_id <> person_id)
);

alter table public.discover_passes enable row level security;

drop policy if exists "read own passes" on public.discover_passes;
create policy "read own passes" on public.discover_passes
  for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "insert own passes" on public.discover_passes;
create policy "insert own passes" on public.discover_passes
  for insert to authenticated
  with check (owner_id = auth.uid());

grant select, insert on public.discover_passes to authenticated;
