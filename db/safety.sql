-- Report and block. Run after schema.sql. Safe to re-run.
--
-- Blocking hides that person both ways: profiles, messages, and posts.
-- Reports are stored for the developer. Members can insert their own reports
-- and cannot read anyone else's.

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint no_self_block check (blocker_id <> blocked_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_user_id uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('profile', 'message', 'post', 'problem')),
  target_id text,
  reason text not null check (char_length(reason) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.blocks enable row level security;
alter table public.content_reports enable row level security;

drop policy if exists "read own blocks" on public.blocks;
create policy "read own blocks" on public.blocks
  for select to authenticated
  using (blocker_id = auth.uid() or blocked_id = auth.uid());

drop policy if exists "create own blocks" on public.blocks;
create policy "create own blocks" on public.blocks
  for insert to authenticated
  with check (blocker_id = auth.uid());

drop policy if exists "delete own blocks" on public.blocks;
create policy "delete own blocks" on public.blocks
  for delete to authenticated
  using (blocker_id = auth.uid());

drop policy if exists "insert own reports" on public.content_reports;
create policy "insert own reports" on public.content_reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists "read own reports" on public.content_reports;
create policy "read own reports" on public.content_reports
  for select to authenticated
  using (reporter_id = auth.uid());

grant select, insert, delete on public.blocks to authenticated;
grant select, insert on public.content_reports to authenticated;

create or replace function public.users_are_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;

drop policy if exists "auth read profiles" on public.profiles;
create policy "auth read profiles" on public.profiles
  for select to authenticated
  using (not public.users_are_blocked(auth.uid(), id));

drop policy if exists "posts read" on public.feed_posts;
create policy "posts read" on public.feed_posts
  for select to authenticated
  using (not public.users_are_blocked(auth.uid(), author_id));

drop policy if exists "comments read" on public.feed_comments;
create policy "comments read" on public.feed_comments
  for select to authenticated
  using (not public.users_are_blocked(auth.uid(), author_id));

drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages
  for select to authenticated
  using (
    (sender_id = auth.uid() or recipient_id = auth.uid())
    and not public.users_are_blocked(
      auth.uid(),
      case when sender_id = auth.uid() then recipient_id else sender_id end
    )
  );

drop policy if exists "send messages" on public.messages;
create policy "send messages" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and not public.users_are_blocked(auth.uid(), recipient_id)
  );
