# Sidebarr architecture at 2e9e537

The Expo app runs on iOS, Android and web. Screens call TypeScript services directly. Supabase handles authentication, shared data, realtime subscriptions, avatar storage and privileged operations. The diagrams describe the checked-out code. Dashed arrows mark optional paths, deployment steps or integrations without a screen caller.

## Application and infrastructure

```mermaid
flowchart TB
  subgraph Delivery["Build and delivery"]
    Build["app.json · Expo plugins · eas.json"]
    EAS["EAS builds and updates"]
    Build --> EAS
  end
  subgraph Client["Expo Router · React Native and web"]
    Root["src/app/_layout.tsx · AuthProvider · protected stack"]
    Public["Welcome · sign-in · email OTP · callback · invite · legal"]
    Setup["Onboarding · edit profile · privacy · notifications"]
    Tabs["Signed-in tabs · profile via header"]
    Map["Discover · network map · problems · experts"]
    People["People · person · Relations · QR · contacts · invites"]
    Feed["Conversations · posts · comments · algorithms"]
    Chat["Messages · direct chat · group threads"]
    Events["Sidebarr · events · calendars · gatherings"]
    UI["Shared components · theme · hooks · web desktop frame"]
    Root --> Public & Setup & Tabs
    Root --> UI
    Tabs --> Map & People & Feed & Events
    People --> Chat
    Map --> Events & Chat
    Feed --> Chat
    Public & Setup --> Auth
    People --> Social & Match
    Map --> Social & Match & Expert
    Events --> EventData & Match
    Chat --> Messaging
    Feed --> Posts & Rank
    Setup --> Safety & Social
    People & Feed & Chat --> Safety
    Auth["context/auth · services/auth · config/auth"]
    Social["Profiles · avatars · connections · search · imports"]
    Match["Local relevance · clustering · gathering logic · AI adapters"]
    Expert["data/experts · expert-gate"]
    EventData["Events · attendees · calendars"]
    Messaging["data/messages · data/groups"]
    Posts["data/feed · data/algorithms"]
    Rank["algorithm/engine · graph · signals"]
    Safety["safety/moderation · account deletion"]
    SDK["services/supabase/client.ts · nullable client"]
    Auth & Social & Match & EventData & Messaging & Posts & Safety --> SDK
    Expert --> Memory["Process memory · claims · problems · replies · bookings"]
    Auth & Posts & Public --> Device["AsyncStorage · session · user · active algorithm · pending invite"]
    Social & Posts & EventData & Auth -.-> Demo["Bundled fixtures and local demo state"]
    Checkout["payments/session · browser checkout helper"] -.-> SDK
  end
  EAS -.-> Root
  subgraph Backend["Supabase"]
    Identity["Auth · OAuth · email OTP"]
    Data["Postgres · PostgREST · RPC · row-level security"]
    Live["Realtime · message and group channels"]
    Storage["avatars bucket"]
    Edge["Deno Edge Functions"]
    Identity -->|profile trigger| Data
    Data --> Live
  end
  SDK --> Identity & Data & Live & Storage & Edge
  SQL["db/schema.sql · feature SQL · policies · triggers"] -.-> Data & Storage
  Functions["supabase/functions · six handlers"] -.-> Edge
  Identity --> Providers["Google · Apple · GitHub · LinkedIn"]
  Social --> Lookups["Photon places · Clearbit companies"]
  Edge --> Vendors["OpenAI · event providers · SMTP · Stripe"]
```

The client needs both public Supabase environment variables. The web static renderer also skips client creation. Demo behavior varies by service. For example, connections use fixtures without a backend and throw on a missing live session. The active feed algorithm stays on the device even when custom definitions sync to Postgres.

## Shared data and server-side operations

```mermaid
flowchart LR
  subgraph DB["Postgres · db/"]
    Profiles["profiles · interests · profile_phones"]
    Graph["connections · discover_passes · imported_contacts"]
    Invites["invite_codes · lookup_counts"]
    Search["find_people · my_invite_code · invite_from · accept_invite · set_my_phone"]
    Posts["feed_posts · feed_comments · feed_votes · feed_reactions"]
    Notify["notifications"]
    Algorithms["feed_algorithms"]
    Direct["messages"]
    Groups["group_threads · group_members · group_messages"]
    Events["events · event_calendars · event_attendees"]
    Reports["blocks · content_reports"]
    Accounts["expert_stripe_accounts"]
    Vector["profile_embeddings · match_candidates RPC"]
    Profiles --> Graph & Posts & Direct & Groups & Events & Reports
    Profiles --> Vector
    Search --> Invites & Profiles & Graph
    Posts -->|comment trigger| Notify
    Profiles --> Algorithms
  end
  subgraph Functions["supabase/functions/"]
    Match["match-agent"]
    Gather["gathering-agent"]
    Ingest["ingest-events"]
    Alert["report-alert"]
    Delete["delete-account"]
    Book["book-session"]
  end
  App["Expo services"] --> Search & Profiles & Graph & Posts & Notify & Algorithms & Direct & Groups & Events & Reports
  App --> Match & Gather & Ingest & Delete
  App -.->|checkout helper only| Book
  Match & Gather --> OpenAI["OpenAI · configurable model"]
  Schedule["Configured cron"] -.-> Ingest
  Ingest --> Sources["Luma · Eventbrite · event search"]
  Ingest -->|upsert and enrich| Events
  Reports -->|insert trigger · pg_net| Alert
  Alert --> SMTP["IONOS SMTP"]
  Alert --> Profiles
  Delete --> Profiles & Accounts & Avatars["Avatar storage"] & Users["Auth users"]
  Book --> Accounts & Stripe["Stripe Checkout · create and confirm"]
  Direct & Groups --> Realtime["Realtime subscriptions"] --> App
```

Arrows inside Postgres show domain relationships and trigger effects. See [database setup](../db/README.md) for SQL ordering and [function setup](../supabase/functions/README.md) for deployment. The report trigger lives in [supabase/report-alert.sql](../supabase/report-alert.sql). The vector RPC exists in SQL. The app currently fetches candidates from profiles and connections.

## Ranking and gathering flows

```mermaid
flowchart LR
  Candidates["data/people · candidates"] --> Local["rankPeople · relevanceScore + heuristic reason"]
  Candidates --> Agent["rankWithAgent · match-agent"]
  Local --> People["People · initial ranking and fallback"]
  Agent -->|AI order and reason · local score| People
  People --> Filter["Dismissed · connected · interests"]
  Map["Network map and person detail"] --> Relevance["Local relevance · optional activity"]
  Map --> Clusters["Constellations · event focus"]
  Feed["Conversations"] --> Engine["Local graph · filters · weighted post signals"]
  Ask["Compose gathering"] --> Parse["gathering-agent · local parser fallback"]
  Parse --> Assemble["assembleGathering · intent and candidates"]
  Agent -.-> Assemble
  Assemble --> Preview["Preview · event creation · invitations"]
```

## Review findings

- **Consolidate profile conversion.** [people.ts](../src/services/data/people.ts) exports the shared field list, row type and converter. Connections, messages and groups repeat these definitions. Reusing the shared code would remove three mappings. Check the optional outline fields first because the shared converter normalizes expertise, experience and LinkedIn data.
- **Keep ranking tied to its inputs.** [discover.tsx](../src/app/(app)/discover.tsx) prefers cached AI results after a successful request. A later candidate refresh can leave the previous ranking visible if the new request fails. Clear the previous result when the viewer or candidate set changes and exercise a successful request followed by a failed refresh.
- **Clarify the expert workflow.** [experts.ts](../src/services/data/experts.ts) starts with an empty process-local store. The [checkout helper](../src/services/payments/session.ts) has no screen caller. Persist claims, problems, replies and bookings before relying on them across sessions.
- **Make the test runner reproducible.** [run-tests.mjs](../scripts/run-tests.mjs) discovers tests automatically, then invokes unpinned `tsx` through npx for each file. A local development dependency would let the lockfile determine the runner version.
```
