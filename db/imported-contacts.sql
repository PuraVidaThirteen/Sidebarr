-- Sidebarr — imported contacts (e.g. a LinkedIn connections export)
--
-- A user's PRIVATE address book of people they already know but who may not be
-- on Sidebarr. Owner-scoped via RLS and intentionally NOT surfaced in Discover
-- (these are not Sidebarr profiles — we don't create public profiles for people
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

-- Identity is the dedupe key: LinkedIn slug, else email, else name|company.
-- The older (name, company) unique key treats a blank company as distinct, so
-- re-importing this file duplicated people. Safe to re-run.
alter table imported_contacts add column if not exists identity text;
alter table imported_contacts add column if not exists invited_at timestamptz;

update imported_contacts
set identity = coalesce(
  nullif(lower(substring(profile_url from 'linkedin\.com/in/([^/?#]+)')), ''),
  case when nullif(email, '') is not null then 'email:' || lower(email) end,
  'name:' || lower(name) || '|' || lower(coalesce(company, ''))
)
where identity is null;

delete from imported_contacts a
using imported_contacts b
where a.owner_id = b.owner_id
  and a.source = b.source
  and a.identity = b.identity
  and (
    a.created_at > b.created_at
    or (a.created_at = b.created_at and a.ctid > b.ctid)
  );

alter table imported_contacts alter column identity set not null;

create unique index if not exists imported_contacts_identity_idx
  on imported_contacts (owner_id, source, identity);

alter table imported_contacts drop constraint if exists imported_contacts_owner_id_source_name_company_key;

drop policy if exists "update own imported contacts" on imported_contacts;
create policy "update own imported contacts" on imported_contacts
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
