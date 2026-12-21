-- Sidebarr — direct messaging (1:1)
-- Run after schema.sql + auth-setup.sql. A conversation is simply the set of
-- messages between two profiles.

create table if not exists messages (
  id           uuid primary key default uuid_generate_v4(),
  sender_id    uuid not null references profiles (id) on delete cascade,
  recipient_id uuid not null references profiles (id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 4000),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  constraint no_self_message check (sender_id <> recipient_id)
);

create index if not exists messages_pair_idx on messages (sender_id, recipient_id, created_at);
create index if not exists messages_recipient_idx on messages (recipient_id, created_at desc);

alter table messages enable row level security;

drop policy if exists "read own messages" on messages;
create policy "read own messages" on messages
  for select to authenticated using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "send messages" on messages;
create policy "send messages" on messages
  for insert to authenticated with check (sender_id = auth.uid());

-- Mark messages sent to you as read.
drop policy if exists "mark messages read" on messages;
create policy "mark messages read" on messages
  for update to authenticated using (recipient_id = auth.uid());

-- Enable Supabase Realtime so new messages stream into open chats.
-- (Harmless if the table is already in the publication.)
do $$
begin
  alter publication supabase_realtime add table messages;
exception when duplicate_object then null;
end $$;
