-- Sidebarr — user-defined feed algorithms ("define your algorithm")
-- Run after schema.sql + auth-setup.sql. Idempotent / safe to re-run.
--
-- An algorithm is a small declarative recipe, not code: a set of hard `filters`
-- and weighted `signals`, stored as jsonb. Ranking runs client-side over posts
-- the app already fetched, so nothing here needs server compute. This table is
-- just durable, cross-device storage for a user's saved recipes. Built-in
-- algorithms (Latest / Popular / Close ties / Shuffle) live in the app code, not here.

create table if not exists feed_algorithms (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  description text,
  icon        text,
  -- { onlyMyNetwork?: bool, mutedKeywords?: text[], interests?: text[] }
  filters     jsonb not null default '{}'::jsonb,
  -- { recency?: int, popularity?: int, discussion?: int, affinity?: int, closeness?: int, chance?: int }
  weights     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists feed_algorithms_user_idx on feed_algorithms (user_id, created_at);

alter table feed_algorithms enable row level security;

drop policy if exists "read own algorithms" on feed_algorithms;
create policy "read own algorithms" on feed_algorithms
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "create own algorithms" on feed_algorithms;
create policy "create own algorithms" on feed_algorithms
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "update own algorithms" on feed_algorithms;
create policy "update own algorithms" on feed_algorithms
  for update to authenticated using (user_id = auth.uid());

drop policy if exists "delete own algorithms" on feed_algorithms;
create policy "delete own algorithms" on feed_algorithms
  for delete to authenticated using (user_id = auth.uid());
