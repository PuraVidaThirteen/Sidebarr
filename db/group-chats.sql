-- Group chats: multi-person threads (used by the Sidebarr map "invite to an
-- event" flow). A thread has members and messages; RLS scopes everything to the
-- thread's members. Run once in the Supabase SQL editor. Safe to re-run.

create extension if not exists "uuid-ossp";

create table if not exists group_threads (
  id         uuid primary key default uuid_generate_v4(),
  title      text not null,
  event_id   uuid references events (id) on delete set null,
  created_by uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists group_members (
  thread_id  uuid not null references group_threads (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  primary key (thread_id, profile_id)
);

create table if not exists group_messages (
  id         uuid primary key default uuid_generate_v4(),
  thread_id  uuid not null references group_threads (id) on delete cascade,
  sender_id  uuid not null references profiles (id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

create index if not exists group_members_profile_idx on group_members (profile_id);
create index if not exists group_messages_thread_idx on group_messages (thread_id, created_at);

-- Membership test as SECURITY DEFINER so RLS policies can call it without
-- recursing on group_members.
create or replace function is_group_member(t uuid) returns boolean
  language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where thread_id = t and profile_id = auth.uid());
$$;

-- Whether the current user created the thread — SECURITY DEFINER so the members
-- insert policy can check it without being blocked by group_threads' own RLS
-- (the creator isn't a member yet at the moment they add members).
create or replace function is_thread_creator(t uuid) returns boolean
  language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_threads where id = t and created_by = auth.uid());
$$;

alter table group_threads enable row level security;
alter table group_members enable row level security;
alter table group_messages enable row level security;

drop policy if exists "threads read" on group_threads;
create policy "threads read" on group_threads for select to authenticated using (is_group_member(id) or created_by = auth.uid());
drop policy if exists "threads insert" on group_threads;
create policy "threads insert" on group_threads for insert to authenticated with check (created_by = auth.uid());

drop policy if exists "members read" on group_members;
create policy "members read" on group_members for select to authenticated using (is_group_member(thread_id));
drop policy if exists "members insert" on group_members;
create policy "members insert" on group_members for insert to authenticated
  with check (is_thread_creator(thread_id) or profile_id = auth.uid());

drop policy if exists "messages read" on group_messages;
create policy "messages read" on group_messages for select to authenticated using (is_group_member(thread_id));
drop policy if exists "messages insert" on group_messages;
create policy "messages insert" on group_messages for insert to authenticated
  with check (sender_id = auth.uid() and is_group_member(thread_id));

-- Realtime for live group messages (ignore if already published).
do $$ begin
  alter publication supabase_realtime add table group_messages;
exception when others then null; end $$;
