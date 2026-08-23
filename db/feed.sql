-- Feed: text posts with comments, plus a companion file
-- `db/feed-reactions.sql` for like / fire / other emoji reactions.
-- Run once in the Supabase SQL editor. Safe to re-run.

create extension if not exists "uuid-ossp";

create table if not exists feed_posts (
  id         uuid primary key default uuid_generate_v4(),
  author_id  uuid not null references profiles (id) on delete cascade,
  title      text not null,
  body       text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists feed_comments (
  id         uuid primary key default uuid_generate_v4(),
  post_id    uuid not null references feed_posts (id) on delete cascade,
  author_id  uuid not null references profiles (id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

create table if not exists feed_votes (
  post_id    uuid not null references feed_posts (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  primary key (post_id, profile_id)
);

create table if not exists notifications (
  id           uuid primary key default uuid_generate_v4(),
  recipient_id uuid not null references profiles (id) on delete cascade,
  actor_id     uuid references profiles (id) on delete set null,
  type         text not null,          -- 'feed_comment'
  post_id      uuid references feed_posts (id) on delete cascade,
  preview      text,
  read         boolean not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists feed_posts_created_idx on feed_posts (created_at desc);
create index if not exists feed_comments_post_idx on feed_comments (post_id, created_at);
create index if not exists notifications_recipient_idx on notifications (recipient_id, read, created_at desc);

-- Notify the post's author when someone else comments. SECURITY DEFINER so it
-- can write a notification row for another user without an open insert policy.
create or replace function notify_on_feed_comment() returns trigger
  language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  select author_id into author from feed_posts where id = new.post_id;
  if author is not null and author <> new.author_id then
    insert into notifications (recipient_id, actor_id, type, post_id, preview)
    values (author, new.author_id, 'feed_comment', new.post_id, left(new.body, 140));
  end if;
  return new;
end $$;

drop trigger if exists on_feed_comment on feed_comments;
create trigger on_feed_comment after insert on feed_comments
  for each row execute function notify_on_feed_comment();

alter table feed_posts enable row level security;
alter table feed_comments enable row level security;
alter table feed_votes enable row level security;
alter table notifications enable row level security;

-- Posts + comments are a public feed: any signed-in user can read; you write as
-- yourself.
drop policy if exists "posts read" on feed_posts;
create policy "posts read" on feed_posts for select to authenticated using (true);
drop policy if exists "posts insert" on feed_posts;
create policy "posts insert" on feed_posts for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "comments read" on feed_comments;
create policy "comments read" on feed_comments for select to authenticated using (true);
drop policy if exists "comments insert" on feed_comments;
create policy "comments insert" on feed_comments for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "votes read" on feed_votes;
create policy "votes read" on feed_votes for select to authenticated using (true);
drop policy if exists "votes write" on feed_votes;
create policy "votes write" on feed_votes for insert to authenticated with check (profile_id = auth.uid());
drop policy if exists "votes delete" on feed_votes;
create policy "votes delete" on feed_votes for delete to authenticated using (profile_id = auth.uid());

-- Notifications are private to the recipient.
drop policy if exists "notifications read" on notifications;
create policy "notifications read" on notifications for select to authenticated using (recipient_id = auth.uid());
drop policy if exists "notifications update" on notifications;
create policy "notifications update" on notifications for update to authenticated using (recipient_id = auth.uid());

-- Optional demo seed (authored by the seeded profiles). Safe to re-run.
insert into feed_posts (id, author_id, title, body, created_at) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','Best way to warm-intro two founders?','Trying to connect a friend raising a seed round with an angel I know. Do you cc both, or ask each first?', now() - interval '42 minutes'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a2','Anyone going to the AI Product Builders demo night?','Great lineup this year — reply if you are going and let us meet up beforehand.', now() - interval '3 hours'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a3','Underrated networking tip','Follow up within 24h with one specific thing you will do. Beats "great to meet you" every time.', now() - interval '1 day')
on conflict (id) do nothing;

insert into feed_comments (id, post_id, author_id, body, created_at) values
  ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a4','So true — specificity is everything.', now() - interval '20 hours')
on conflict (id) do nothing;

insert into feed_votes (post_id, profile_id) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a4')
on conflict do nothing;
