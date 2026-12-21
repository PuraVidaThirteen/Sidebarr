-- Sidebarr — data model
--
-- Cloud-agnostic PostgreSQL + pgvector. Runs as-is on Supabase, Google Cloud
-- SQL, or AWS RDS/Aurora (Postgres). The social graph is modeled *relationally*
-- (nodes = rows, edges = the `connections` table) — the correct graph-shaped
-- model without committing to a graph-DB engine. AI matching is powered by
-- pgvector similarity search, with graph structure used as a ranking signal.
--
-- See db/README.md for how to apply and the Supabase RLS notes.

create extension if not exists "uuid-ossp";
create extension if not exists vector;      -- pgvector: semantic matching

-- ---------------------------------------------------------------------------
-- Profiles (nodes)
-- ---------------------------------------------------------------------------
create type auth_provider as enum ('google', 'linkedin', 'github', 'apple', 'email');

create table profiles (
  id            uuid primary key default uuid_generate_v4(),
  -- On Supabase, set this to auth.users.id instead of a fresh uuid.
  name          text        not null,
  headline      text        not null default '',
  company       text,
  location      text,
  event_radius integer     not null default 30,
  avatar_url    text,
  email         text        unique,
  provider      auth_provider,
  -- Denormalized tags for fast filtering; canonical list lives in `interests`.
  interests     text[]      not null default '{}',
  open_to       text[]      not null default '{}',
  -- What this person can be asked about. Same labels as `interests`.
  expertise     text[]      not null default '{}',
  -- Up to four roles: {id, role, organization, startYear, endYear, summary}.
  experience    jsonb       not null default '[]',
  linkedin_url  text,
  onboarded_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index profiles_interests_idx on profiles using gin (interests);
create index profiles_expertise_idx on profiles using gin (expertise);
create index profiles_location_idx  on profiles (location);

-- Canonical interest catalog (keeps tags consistent across profiles/events).
create table interests (
  id    serial primary key,
  label text not null unique
);

-- ---------------------------------------------------------------------------
-- Connections (graph edges)
-- ---------------------------------------------------------------------------
create type connection_status as enum ('pending', 'accepted', 'declined');

create table connections (
  id            uuid primary key default uuid_generate_v4(),
  requester_id  uuid not null references profiles (id) on delete cascade,
  addressee_id  uuid not null references profiles (id) on delete cascade,
  status        connection_status not null default 'pending',
  context       text,                 -- "Met at Design Leaders Roundtable"
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint no_self_connection check (requester_id <> addressee_id),
  constraint unique_pair unique (requester_id, addressee_id)
);

create index connections_requester_idx on connections (requester_id, status);
create index connections_addressee_idx on connections (addressee_id, status);

-- A Discover skip. Kept for the life of the account. There is no client delete.
create table discover_passes (
  owner_id   uuid not null references profiles (id) on delete cascade,
  person_id  uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, person_id),
  constraint no_self_pass check (owner_id <> person_id)
);

-- Mutual-connection count between two people — the graph signal the matcher
-- boosts with. This 1–2 hop query is exactly what Postgres handles well; a
-- dedicated graph DB only earns its place if deep multi-hop traversal becomes
-- the core, at-scale experience (see README).
create or replace function mutual_connection_count(a uuid, b uuid)
returns integer language sql stable as $$
  with a_friends as (
    select case when requester_id = a then addressee_id else requester_id end as friend
    from connections
    where status = 'accepted' and (requester_id = a or addressee_id = a)
  ),
  b_friends as (
    select case when requester_id = b then addressee_id else requester_id end as friend
    from connections
    where status = 'accepted' and (requester_id = b or addressee_id = b)
  )
  select count(*)::int from a_friends join b_friends using (friend);
$$;

-- ---------------------------------------------------------------------------
-- Events (sourced from Luma / Eventbrite / Sidebarr itself)
-- ---------------------------------------------------------------------------
create type event_source as enum ('luma', 'eventbrite', 'network');
create type event_format as enum ('In person', 'Virtual', 'Hybrid');

create table events (
  id          uuid primary key default uuid_generate_v4(),
  source      event_source not null,
  source_id   text,                    -- id in Luma/Eventbrite; null for native
  title       text not null,
  host        text,
  description text,                    -- the host's own write-up, plain text
  cover_url   text,
  starts_at   timestamptz not null,
  venue       text,
  city        text,
  latitude    double precision,
  longitude   double precision,
  format      event_format not null default 'In person',
  price       text,
  tags        text[] not null default '{}',
  source_attendee_count integer,     -- real guest count from the source (Luma)
  created_at  timestamptz not null default now(),
  unique (source, source_id)
);

create index events_starts_at_idx on events (starts_at);
create index events_tags_idx      on events using gin (tags);

create table event_attendees (
  event_id   uuid not null references events (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  status     text not null default 'going',
  created_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);

-- ---------------------------------------------------------------------------
-- Embeddings (AI matching)
-- ---------------------------------------------------------------------------
-- A profile's goals/bio embedded to a vector. Matching = nearest-neighbour
-- search here, then re-ranked by graph signals (mutuals) and hard filters
-- (location, interests). 1536 dims suits OpenAI/text-embedding-3-small; adjust
-- to your model. An LLM agent reasons over the top candidates to explain "why
-- you match" — the store just serves the candidate set.
create table profile_embeddings (
  profile_id uuid primary key references profiles (id) on delete cascade,
  embedding  vector(1536) not null,
  updated_at timestamptz not null default now()
);

-- Approximate nearest-neighbour index (cosine distance).
create index profile_embeddings_ann_idx
  on profile_embeddings using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- Candidate matches for a viewer: closest embeddings, excluding self and people
-- already connected/requested. Graph + interest re-ranking happens on top.
create or replace function match_candidates(viewer uuid, limit_n integer default 20)
returns table (profile_id uuid, similarity real) language sql stable as $$
  select pe.profile_id,
         1 - (pe.embedding <=> (select embedding from profile_embeddings where profile_id = viewer)) as similarity
  from profile_embeddings pe
  where pe.profile_id <> viewer
    and pe.profile_id not in (
      select case when requester_id = viewer then addressee_id else requester_id end
      from connections
      where requester_id = viewer or addressee_id = viewer
    )
  order by pe.embedding <=> (select embedding from profile_embeddings where profile_id = viewer)
  limit limit_n;
$$;

-- ---------------------------------------------------------------------------
-- Row-Level Security (Supabase / any Postgres with auth.uid())
-- ---------------------------------------------------------------------------
-- Enable RLS so the mobile app can query the DB directly and safely, with no
-- custom CRUD server code. Example (Supabase) — adapt the uid() source to your
-- platform:
--
--   alter table profiles enable row level security;
--   create policy "profiles are readable by authenticated users"
--     on profiles for select to authenticated using (true);
--   create policy "you can update your own profile"
--     on profiles for update to authenticated using (id = auth.uid());
--
--   alter table connections enable row level security;
--   create policy "see connections you're part of"
--     on connections for select to authenticated
--     using (requester_id = auth.uid() or addressee_id = auth.uid());
--
-- Keep client secrets (OAuth exchange, event-source API keys) in Edge/Cloud
-- Functions, never in the app.
