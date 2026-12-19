-- Find people by name, email, or phone, and connect through a personal invite.
-- Run after schema.sql, settings.sql and safety.sql. Safe to re-run.
--
-- Phone numbers are kept out of `profiles`, which every member can read. Only
-- the owner can read their number. Others can only match one they already know.

create table if not exists public.profile_phones (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  phone      text not null check (phone ~ '^[1-9][0-9]{7,14}$'),
  updated_at timestamptz not null default now()
);
create index if not exists profile_phones_phone_idx on public.profile_phones (phone);

-- One live code per member. Whoever opens it can connect with that member.
create table if not exists public.invite_codes (
  code       text primary key,
  owner_id   uuid not null unique references public.profiles (id) on delete cascade,
  expires_at timestamptz not null
);

-- Counts email, phone and code lookups so nobody can work through a list of them.
create table if not exists public.lookup_counts (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  used       integer not null default 0,
  primary key (profile_id, day)
);

alter table public.profile_phones enable row level security;
alter table public.invite_codes   enable row level security;
alter table public.lookup_counts  enable row level security;

revoke all on public.profile_phones, public.invite_codes, public.lookup_counts from anon, authenticated;
grant select on public.profile_phones to authenticated;

drop policy if exists "read own phone" on public.profile_phones;
create policy "read own phone" on public.profile_phones
  for select to authenticated using (profile_id = auth.uid());

-- Digits with the country code. Ten digits and no "+" is read as a US number.
create or replace function public.normalize_phone(raw text)
returns text language sql immutable set search_path = '' as $$
  with d as (
    select regexp_replace(regexp_replace(coalesce(raw, ''), '\D', '', 'g'), '^00', '') as digits,
           btrim(coalesce(raw, '')) like '+%' as international
  ), n as (
    select case when not international and digits ~ '^[2-9][0-9]{9}$' then '1' || digits else digits end as phone from d
  )
  select case when phone ~ '^[1-9][0-9]{7,14}$' then phone end from n;
$$;

-- A signed-in member, not a guest session. Errors otherwise.
create or replace function public.require_member()
returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create or replace function public.count_lookup(me uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total integer;
begin
  insert into public.lookup_counts as c (profile_id, day, used) values (me, current_date, 1)
  on conflict (profile_id, day) do update set used = c.used + 1
  returning used into total;
  if total > 200 then
    raise exception 'Too many lookups today. Try again tomorrow.' using errcode = 'P0001';
  end if;
end;
$$;

-- Save your own number, or clear it with an empty value. Returns what was saved.
create or replace function public.set_my_phone(raw text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member();
  clean text := public.normalize_phone(raw);
begin
  if btrim(coalesce(raw, '')) = '' then
    delete from public.profile_phones where profile_id = me;
    return null;
  end if;
  if clean is null then
    raise exception 'Enter a full phone number.' using errcode = '22023';
  end if;
  insert into public.profile_phones (profile_id, phone) values (me, clean)
  on conflict (profile_id) do update set phone = excluded.phone, updated_at = now();
  return clean;
end;
$$;

-- Names match from the start of each word. An email or phone must match in full,
-- and the result never says which one matched. Email is the confirmed sign-in
-- address, because members can edit the copy on their profile.
create or replace function public.find_people(q text)
returns table (id uuid, name text, headline text, company text, location text,
               avatar_url text, interests text[], open_to text[])
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member();
  term text := lower(btrim(coalesce(q, '')));
  by_email boolean := term ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$';
  by_phone text := case when term ~ '^\+?[0-9\s().-]+$' then public.normalize_phone(term) end;
  words text[];
begin
  if char_length(term) < 2 or char_length(term) > 254 then return; end if;

  if by_email or by_phone is not null then
    perform public.count_lookup(me);
  else
    term := regexp_replace(normalize(term, NFD), U&'[\0300-\036F]', '', 'g');
    -- Treat % _ \ as plain text.
    select array_agg('% ' || regexp_replace(w, '([\\%_])', '\\\1', 'g') || '%')
      into words from regexp_split_to_table(term, '[\s-]+') w where w <> '';
    if words is null then return; end if;
  end if;

  return query
    select p.id, p.name, p.headline, p.company, p.location, p.avatar_url, p.interests, p.open_to
    from public.profiles p
    where p.id <> me
      and not public.users_are_blocked(me, p.id)
      and (p.discoverable or exists (
        select 1 from public.connections c
        where c.status = 'accepted'
          and ((c.requester_id = me and c.addressee_id = p.id) or (c.requester_id = p.id and c.addressee_id = me))))
      and case
        when by_email then exists (
          select 1 from auth.users u
          where u.id = p.id and lower(u.email) = term and u.email_confirmed_at is not null)
        when by_phone is not null then exists (
          select 1 from public.profile_phones f where f.profile_id = p.id and f.phone = by_phone)
        else ' ' || translate(regexp_replace(normalize(lower(p.name), NFD), U&'[\0300-\036F]', '', 'g'), '-', ' ')
          like all (words)
      end
    order by p.name, p.id
    limit 25;
end;
$$;

-- Your code, good for 30 days. A new one is made when a week or less is left.
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member();
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  found_code text;
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  i integer;
begin
  select code into found_code from public.invite_codes
    where owner_id = me and expires_at > now() + interval '7 days';
  if found_code is not null then return found_code; end if;

  found_code := '';
  -- Bytes 6 and 8 of a uuid are partly fixed, so skip them.
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    found_code := found_code || substr(letters, get_byte(bytes, i) % 32 + 1, 1);
  end loop;
  insert into public.invite_codes (code, owner_id, expires_at) values (found_code, me, now() + interval '30 days')
  on conflict (owner_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return found_code;
end;
$$;

create or replace function public.invite_owner(invite text, me uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select i.owner_id from public.invite_codes i
  where i.code = upper(regexp_replace(coalesce(invite, ''), '[^A-Za-z0-9]', '', 'g'))
    and i.expires_at > now()
    and not public.users_are_blocked(me, i.owner_id);
$$;

-- Who an invite is from. No row when it is wrong, expired, or they are blocked.
create or replace function public.invite_from(invite text)
returns table (id uuid, name text, headline text, company text, location text,
               avatar_url text, interests text[], open_to text[])
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member();
begin
  perform public.count_lookup(me);
  return query
    select p.id, p.name, p.headline, p.company, p.location, p.avatar_url, p.interests, p.open_to
    from public.profiles p where p.id = public.invite_owner(invite, me);
end;
$$;

-- Connect with the sender right away: they agreed by sending it. Returns their id.
create or replace function public.accept_invite(invite text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member();
  sender uuid;
begin
  perform public.count_lookup(me);
  sender := public.invite_owner(invite, me);
  if sender is null then
    raise exception 'That invite has expired or is not valid.' using errcode = '22023';
  end if;
  if sender = me then
    raise exception 'That is your own invite.' using errcode = '22023';
  end if;

  update public.connections set status = 'accepted', updated_at = now()
    where status <> 'accepted'
      and ((requester_id = me and addressee_id = sender) or (requester_id = sender and addressee_id = me));
  if not exists (select 1 from public.connections
    where (requester_id = me and addressee_id = sender) or (requester_id = sender and addressee_id = me)) then
    insert into public.connections (requester_id, addressee_id, status, context)
    values (sender, me, 'accepted', 'Connected by invite')
    on conflict (requester_id, addressee_id) do update set status = 'accepted', updated_at = now();
  end if;
  return sender;
end;
$$;

revoke execute on function
  public.normalize_phone(text), public.require_member(), public.count_lookup(uuid), public.set_my_phone(text),
  public.find_people(text), public.my_invite_code(), public.invite_owner(text, uuid),
  public.invite_from(text), public.accept_invite(text)
from public, anon, authenticated;

grant execute on function
  public.set_my_phone(text), public.find_people(text), public.my_invite_code(),
  public.invite_from(text), public.accept_invite(text)
to authenticated;
