#!/usr/bin/env bash
# Checks find-people.sql and tighten-access.sql on a throwaway local Postgres. Never touches Supabase.
#   bash db/find-people.test.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dir="$(mktemp -d /tmp/sbpg.XXXXXX)"
trap 'pg_ctl -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
initdb -D "$dir/data" -U postgres -A trust -E UTF8 --no-sync >/dev/null
pg_ctl -D "$dir/data" -w -l "$dir/log" -o "-k $dir -c listen_addresses=''" start >/dev/null
run() { psql -h "$dir" -U postgres -d postgres -qX -v ON_ERROR_STOP=1 "$@"; }

run <<'SQL'
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create type connection_status as enum ('pending', 'accepted', 'declined');
create table profiles (id uuid primary key, name text not null, headline text not null default '', company text, location text,
  avatar_url text, email text, interests text[] not null default '{}', open_to text[] not null default '{}',
  discoverable boolean not null default true);
create table connections (id uuid primary key default gen_random_uuid(), requester_id uuid not null references profiles on delete cascade,
  addressee_id uuid not null references profiles on delete cascade, status connection_status not null default 'pending', context text,
  created_at timestamptz default now(), updated_at timestamptz default now(), unique (requester_id, addressee_id));
SQL
run -c "set client_min_messages = warning" -f "$here/safety.sql" >/dev/null 2>&1 || true
run <<'SQL'
create table if not exists public.blocks (blocker_id uuid, blocked_id uuid);
create or replace function public.users_are_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)) $$;
SQL
PGOPTIONS='-c client_min_messages=warning' run -f "$here/find-people.sql"
PGOPTIONS='-c client_min_messages=warning' run -f "$here/find-people.sql" # safe to re-run

run <<'SQL'
create table event_attendees (event_id uuid, profile_id uuid);
alter table event_attendees enable row level security;
create policy "dev anon read event_attendees" on event_attendees for select to anon using (true);
insert into event_attendees values (gen_random_uuid(), gen_random_uuid());
alter table profiles enable row level security;
create policy r on profiles for select to authenticated using (true);
create policy u on profiles for update to authenticated using (id = auth.uid());
alter table connections enable row level security;
create policy r on connections for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy i on connections for insert to authenticated with check (requester_id = auth.uid());
create policy u on connections for update to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
insert into profiles (id, name, email) values ('00000000-0000-0000-0000-000000000009', 'Old Copy', 'old@x.com');
SQL
PGOPTIONS='-c client_min_messages=warning' run -f "$here/tighten-access.sql"
PGOPTIONS='-c client_min_messages=warning' run -f "$here/tighten-access.sql" # safe to re-run

run <<'SQL'
insert into profiles (id, name, email, discoverable) values
 ('00000000-0000-0000-0000-000000000001', 'Tim Test',      'tim@x.com', true),
 ('00000000-0000-0000-0000-000000000002', 'José Pérez-Gil','fake@x.com', true),
 ('00000000-0000-0000-0000-000000000003', 'Priya Private', 'p@x.com', false),
 ('00000000-0000-0000-0000-000000000004', 'Bob Blocked',   'b@x.com', true),
 ('00000000-0000-0000-0000-000000000005', '100% Real_Name','r@x.com', true),
 ('00000000-0000-0000-0000-000000000006', 'Una Confirmed', 'u@x.com', true);
insert into auth.users select p.id, v.email, case when p.name like 'Una%' then null else now() end
  from profiles p join (values ('Tim','tim@x.com'), ('Jos','Jose@Real.com'), ('Pri','p@x.com'), ('Bob','b@x.com'),
    ('100','r@x.com'), ('Una','u@x.com')) v(start, email) on left(p.name, 3) = v.start;
insert into blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001');

create function as_user(n int, guest boolean default false) returns void language sql as $$
  select set_config('request.jwt', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || n, 'is_anonymous', guest)::text, false) $$;
create function found(q text) returns text language sql as $$ select coalesce(string_agg(name, ',' order by name), '') from find_people(q) $$;
create function ok(what text, pass boolean) returns void language plpgsql as $$ begin
  if pass is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function fails(what text, stmt text) returns void language plpgsql as $$ begin
  begin execute stmt; exception when others then raise notice 'ok  % (%)', what, sqlerrm; return; end;
  raise exception 'FAILED: % was allowed', what; end $$;
set role authenticated;

do $$
declare c text; c2 text; j constant text := 'José Pérez-Gil';
begin
  perform as_user(2); perform ok('phone saved with country code', set_my_phone('(305) 555-1234') = '13055551234');
  perform as_user(3); perform set_my_phone('+44 20 7946 0958');
  perform as_user(1);
  perform ok('name without accents', found('jose') = j);
  perform ok('second half of a hyphenated name', found('gil') = j);
  perform ok('words in any order', found('perez jos') = j);
  perform ok('hyphen typed', found('pérez-gil') = j);
  perform ok('middle of a word does not match', found('ose') = '');
  perform ok('one letter finds nobody', found('j') = '');
  perform ok('wildcards are plain text', found('%%') = '' and found('__') = '' and found('100%') = '100% Real_Name');
  perform ok('backslash is safe', found('\\') = '');
  perform ok('not yourself', found('tim') = '');
  perform ok('private people are hidden by name', found('priya') = '');
  perform ok('private people are hidden by email and phone', found('p@x.com') = '' and found('+44 20 7946 0958') = '');
  perform ok('blocked people are hidden', found('bob') = '' and found('b@x.com') = '');
  perform ok('email, any case', found(' JOSE@real.com ') = j);
  perform ok('editable profile email is not trusted', found('fake@x.com') = '');
  perform ok('partial email finds nobody', found('jose@real') = '' and found('@real.com') = '');
  perform ok('unconfirmed email finds nobody', found('u@x.com') = '');
  perform ok('phone in any format', found('305-555-1234') = j and found('+1 305 555 1234') = j and found('13055551234') = j);
  perform ok('partial phone finds nobody', found('5551234') = '' and found('305555') = '');
  perform ok('cannot read someone else''s number', (select count(*) from profile_phones) = 0);
  perform fails('reading invite codes', 'select * from invite_codes');
  perform fails('writing a phone directly', 'insert into profile_phones values (auth.uid(), ''13055550000'')');
  perform fails('a bad phone', 'select set_my_phone(''123'')');
  perform fails('calling the internal code lookup', 'select invite_owner(''x'', auth.uid())');

  c := my_invite_code();
  perform ok('code shape', c ~ '^[A-HJ-NP-Z2-9]{8}$');
  perform ok('same code next time', my_invite_code() = c);
  perform fails('using your own invite', format('select accept_invite(%L)', c));
  perform as_user(4); perform ok('blocked person cannot see the invite', not exists (select 1 from invite_from(c)));
  perform fails('blocked person using it', format('select accept_invite(%L)', c));
  perform as_user(3);
  perform ok('invite shows the sender', (select name from invite_from(lower(substr(c,1,4)) || '-' || substr(c,5))) = 'Tim Test');
  perform accept_invite(c); perform accept_invite(c);
  perform as_user(1); perform ok('a private person you are connected to can be found', found('priya') = 'Priya Private');
  perform as_user(2); perform fails('a wrong code', 'select accept_invite(''AAAAAAAA'')');
  perform as_user(2); perform set_my_phone(''); perform as_user(1); perform ok('phone removed', found('3055551234') = '');
  perform as_user(5, true); perform fails('guest session searching', 'select * from find_people(''tim'')');
end $$;

reset role;
select ok('one accepted connection', (select count(*) = 1 and bool_and(status = 'accepted') from connections));
insert into connections (requester_id, addressee_id) values ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001');
select as_user(5); select accept_invite((select code from invite_codes));
select ok('an open request becomes the connection', (select count(*) = 2 and bool_and(status = 'accepted') from connections));
delete from connections;
set role authenticated;
do $$
declare ask uuid; t constant uuid := '00000000-0000-0000-0000-000000000001'; j constant uuid := '00000000-0000-0000-0000-000000000002';
begin
  perform as_user(1);
  perform ok('no profile holds an email', (select count(*) = 7 and count(email) = 0 from profiles));
  update profiles set email = 'mine@x.com', headline = 'New' where id = t;
  perform ok('an old app saving an email still saves the rest', (select email is null and headline = 'New' from profiles where id = t));
  perform fails('creating an accepted connection', format('insert into connections (requester_id, addressee_id, status) values (%L, %L, ''accepted'')', t, j));
  insert into connections (requester_id, addressee_id) values (t, j) returning id into ask;
  perform fails('accepting your own request', format('update connections set status = ''accepted'' where id = %L', ask));
  perform fails('swapping who asked', format('update connections set requester_id = %L, addressee_id = %L where id = %L', j, t, ask));
  perform as_user(2);
  update connections set status = 'declined' where id = ask;
  perform as_user(1);
  perform fails('accepting your own declined request', format('update connections set status = ''accepted'' where id = %L', ask));
  update connections set status = 'pending' where id = ask;
  perform ok('asking again after a decline', (select status = 'pending' from connections where id = ask));
  perform as_user(2);
  update connections set status = 'accepted' where id = ask;
  perform ok('the person asked can accept', (select status = 'accepted' from connections where id = ask));
  perform as_user(1);
  update connections set status = 'declined' where id = ask;
  perform ok('either side can end it', (select status = 'declined' from connections where id = ask));
end $$;
reset role;
set role anon;
select ok('event attendance hidden signed out', (select count(*) = 0 from event_attendees));
reset role;
update invite_codes set expires_at = now() - interval '1 minute';
select as_user(6); select fails('an expired code', format('select accept_invite(%L)', (select code from invite_codes)));
update lookup_counts set used = 200;
select as_user(1); select fails('the daily lookup limit', 'select * from find_people(''jose@real.com'')');
select ok('names still work past the limit', found('jose') = 'José Pérez-Gil');
set role anon;
select fails('searching signed out', 'select * from public.find_people(''tim'')');
select fails('reading phones signed out', 'select * from public.profile_phones');
reset role;
delete from profiles; select ok('deleting an account removes its phone, code and counts',
  (select count(*) from profile_phones) + (select count(*) from invite_codes) + (select count(*) from lookup_counts) = 0);
SQL
echo "All checks passed."
