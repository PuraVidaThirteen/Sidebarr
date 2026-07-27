-- Network — imported contacts (e.g. a LinkedIn connections export)
--
-- A user's PRIVATE address book of people they already know but who may not be
-- on Network. Owner-scoped via RLS and intentionally NOT surfaced in Discover
-- (these are not Network profiles — we don't create public profiles for people
-- who never signed up). Run this after schema.sql + auth-setup.sql.

create table if not exists imported_contacts (
  id           uuid primary key default uuid_generate_v4(),
  owner_id     uuid not null references profiles (id) on delete cascade,
  source       text not null default 'linkedin',
  name         text not null,
  email        text,
  company      text,
  position     text,
  profile_url  text,
  connected_on date,
  created_at   timestamptz not null default now(),
  -- Re-importing the same file shouldn't create duplicates.
  unique (owner_id, source, name, company)
);

create index if not exists imported_contacts_owner_idx on imported_contacts (owner_id);

alter table imported_contacts enable row level security;

drop policy if exists "read own imported contacts" on imported_contacts;
create policy "read own imported contacts" on imported_contacts
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists "insert own imported contacts" on imported_contacts;
create policy "insert own imported contacts" on imported_contacts
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "delete own imported contacts" on imported_contacts;
create policy "delete own imported contacts" on imported_contacts
  for delete to authenticated using (owner_id = auth.uid());
