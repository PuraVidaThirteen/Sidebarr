-- Close three gaps in what the database allows. Run after auth-setup.sql and
-- find-people.sql. Safe to re-run. Every released version keeps working.

-- 1. Emails. Members can read each other's profiles, so a profile must not hold
--    an email. The real one stays in auth.users, which the app already falls
--    back to for your own account. The column stays because old versions name it.
create or replace function public.clear_profile_email()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.email := null;
  return new;
end;
$$;
drop trigger if exists clear_profile_email on public.profiles;
create trigger clear_profile_email before insert or update on public.profiles
  for each row execute function public.clear_profile_email();

update public.profiles set email = null where email is not null;

-- 2. Connections. Only the person who was asked can accept. accept_invite() runs
--    as the owner, so it is not limited here.
create or replace function public.guard_connection()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'A new request starts as pending.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
    raise exception 'The people on a connection cannot change.' using errcode = '42501';
  end if;
  if new.status = 'accepted' and old.status <> 'accepted' and auth.uid() is distinct from old.addressee_id then
    raise exception 'Only the person who was asked can accept.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_connection on public.connections;
create trigger guard_connection before insert or update on public.connections
  for each row execute function public.guard_connection();

-- 3. Who is going to an event is for signed-in members.
drop policy if exists "dev anon read event_attendees" on public.event_attendees;
