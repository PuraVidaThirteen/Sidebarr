-- Feed reactions (like, love, elmo-fire, …) + the profile-insert policy
-- posting needs. Run once in the Supabase SQL editor. Safe to re-run.
--
-- Also required for "Post to feed": authenticated users must be able to
-- insert their own `profiles` row. Without it, posting fails with a foreign
-- key error when the signup trigger hasn't created a profile yet.

create table if not exists feed_reactions (
  post_id    uuid not null references feed_posts (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  emoji      text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id, emoji)
);

create index if not exists feed_reactions_post_idx on feed_reactions (post_id);

alter table feed_reactions enable row level security;

drop policy if exists "reactions read" on feed_reactions;
create policy "reactions read" on feed_reactions for select to authenticated using (true);
drop policy if exists "reactions write" on feed_reactions;
create policy "reactions write" on feed_reactions for insert to authenticated with check (profile_id = auth.uid());
drop policy if exists "reactions delete" on feed_reactions;
create policy "reactions delete" on feed_reactions for delete to authenticated using (profile_id = auth.uid());

-- Let a signed-in user create their own profile row (needed before they can
-- author a post, since feed_posts.author_id references profiles.id).
drop policy if exists "insert own profile" on profiles;
create policy "insert own profile" on profiles
  for insert to authenticated with check (id = auth.uid());
