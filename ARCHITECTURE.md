# Sidebarr — Architecture

A map of the codebase. Read this before your first PR.

It's a concise, accurate briefing for anyone picking up work on this codebase.
Read this first, then open the files it points to.

## What this is

**Sidebarr** is a React Native (Expo) mobile app for professional networking. Core
loops: a **Discover** feed of AI-matched people, **Events** (ingested from Luma /
Eventbrite), 1:1 **Connections**, **Messaging**, and a **Profile**. Five sign-in
methods: Google, LinkedIn, GitHub, Apple, Email.

Some identifiers still carry an earlier name and stay as they are, because
changing them would break the live app. The iOS bundle id is
`com.PuraVidaSoftware.Gather`, so it matches the App Store app already set up on that id. The Android package
is `com.puravidasoftware.sidebarr` (renamed before the first Play upload). Scheme: `gather://`.

## Stack

- Expo SDK **57**, React Native **0.86**, React **19.2**, TypeScript
- **expo-router** (file-based routing under `src/app`, typed routes enabled)
- New Architecture + Hermes; React Compiler experiment on
- **Supabase** backend: Postgres + pgvector, Auth, Storage, Realtime, Edge Functions (Deno)
- Supabase project ref: `tacegidsvguxbplwtxvj`

## The one architectural idea that matters

**Every service is provider-agnostic with a mock fallback, so the app runs
identically with or without a backend.** `src/services/supabase/client.ts` exports
`supabase` as `null` when the two `EXPO_PUBLIC_*` env vars are unset (and during web
SSR pre-render). Every data/auth service checks `if (!supabase) return <mock>` and
otherwise talks to Supabase. Consequence: you can build and test any feature with no
keys, and it "goes live" the moment env vars are present. **Preserve this pattern**
in anything you add.

New network-backed fields follow the same shape (see `places.ts` / `companies.ts`):
hit a free keyless API, fall back to a bundled list on any error, never throw.

## Directory map

```
src/
  app/                      # expo-router screens
    (auth)/                 # welcome, sign-in, email, verify
    (app)/                  # tabs: discover, events, connections, profile (+ _layout)
    person/[id], event/[id], chat/[id]
    onboarding, edit-profile, import-contacts, messages,
    settings-privacy, settings-notifications, index, _layout
  components/
    ui/                     # design-system primitives (button, card, text-field,
                            #   avatar, avatar-picker, location-field, company-field, …)
    person-card, event-card, connection-row, avatar-stack, brand/logo, auth/provider-button
  config/auth.ts            # which providers are "configured" (env-driven)
  constants/theme.ts        # design tokens (colors light/dark, Spacing, Radius, Type)
  context/auth.tsx          # AuthProvider + useAuth(): the auth state machine
  data/types.ts             # User, Person, NetworkEvent, NotifPrefs, etc.
  data/mock.ts              # mock people/events/interests used as fallback
  services/
    auth/                   # supabase-auth, google, apple, backend, mock, discovery
    data/                   # people, events, connections, messages, contacts,
                            #   avatar, places, companies  (all mock-fallback)
    matching/               # heuristic + agent (OpenAI) ranking, index, types
    supabase/client.ts      # the null-or-live Supabase client
  hooks/, utils/
db/                         # SQL migrations, run manually in Supabase SQL editor
supabase/functions/         # Edge Functions (Deno): match-agent, ingest-events
```

## Auth (`src/context/auth.tsx`)

- `useAuth()` exposes `user`, `signInWithProvider`, `signInWithEmail`, email OTP
  (`sendEmailCode`/`verifyEmailCode`), `signOut`, and `updateUser(patch)`.
- Session sources: **`mock`** (persisted in AsyncStorage) and **`live`** (Supabase).
  A live session takes precedence; `updateUser` writes through to whichever is active
  (`updateProfile` for live, AsyncStorage for mock).
- **Guests are `authenticated`, not `anon`.** Email/guest sign-in uses Supabase
  Anonymous auth (real `auth.uid()`, no SMTP). This is a recurring RLS gotcha: policies
  must grant the `authenticated` role, not just `anon`.
- Real Google/Apple/LinkedIn OAuth + push require a **dev build** (not Expo Go).
  Providers only "activate" when their env is set (`src/config/auth.ts`), else they
  fall back to a guest/mock session so the UI always works.

## Data model & matching

- Canonical types in `src/data/types.ts`. `profiles` table backs `User`
  (name, headline, company, location, avatar_url, interests, discoverable, notif_prefs).
- **Matching** (`src/services/matching/`): a heuristic scorer runs locally and always
  works; `agent.ts` calls the `match-agent` Edge Function (OpenAI `gpt-4o-mini`, strict
  JSON schema) to re-rank. If the agent is unavailable, the heuristic result stands.
  Discover shows "AI ranked N people…" when the agent succeeds.
- **Standardized fields**: `location` and `company` are type-ahead pickers that store a
  canonical string so members cluster correctly. Location → Photon/OSM
  (`services/data/places.ts` + `components/ui/location-field.tsx`); Company → Clearbit
  autocomplete (`services/data/companies.ts` + `components/ui/company-field.tsx`).
  Both are keyless and fall back to bundled lists offline.
- **Avatars**: `AvatarPicker` (`components/ui/avatar-picker.tsx`) → `expo-image-picker`
  → `services/data/avatar.ts` uploads to the public Supabase Storage `avatars` bucket
  (per-user folder, owner-only RLS) and saves the URL; local-uri fallback in mock mode.

## Backend

- **SQL** lives in `db/*.sql` and is applied manually in the Supabase SQL editor (or via
  the Management API). Files: `schema.sql`, `auth-setup.sql`, `dev-policies.sql`,
  `seed.sql`, `imported-contacts.sql`, `settings.sql`, `messaging.sql`, `avatars.sql`.
  All are idempotent/safe to re-run.
- **Edge Functions** (`supabase/functions/`, Deno, deployed via `supabase functions
  deploy`): `match-agent` (OpenAI ranking), `ingest-events` (Eventbrite + Luma → upsert).
  Secrets (OpenAI key, service_role, event-source tokens) live as Supabase secrets —
  **never** in the app or `.env`.

## Security constraints (hard rules)

- Secrets (OpenAI key, Supabase `service_role`, DB password, OAuth client *secrets*)
  never go in the app, `.env`, issues or pull requests. They live server-side / as Supabase secrets.
- Public values are fine in `.env`: `EXPO_PUBLIC_SUPABASE_URL`, the anon/publishable key,
  OAuth client **IDs**.
- Do not scrape LinkedIn (ToS); contact import is via user-exported CSV.

## Running & verifying

- **iOS dev build**: `npx expo run:ios` (needed after adding any native module; Metro
  then stays running — that's expected, not a hang).
- **Expo Go dev** (no native modules needed): `npx expo start --ios | --android | --web`.
- **Verify loop** used here: `npx tsc --noEmit` + `npx expo lint`
  (+ `npx expo export --platform web` for an SSR sanity check). Drive the simulator with
  `xcrun simctl` (boot, `openurl` the dev-client deep link, `io … screenshot`).

## Current state / setup still pending on the Supabase side

Code is complete and typechecks/lints clean. Remaining **operator** steps (not code):
run any unapplied `db/*.sql`; add OpenAI billing so `match-agent` stops 429-ing (app
falls back to heuristic meanwhile); set `ingest-events` secrets + schedule it; to enable
real LinkedIn OAuth, turn on the `linkedin_oidc` provider, add the `gather://auth-callback`
redirect, and set `EXPO_PUBLIC_LINKEDIN_OAUTH=true`.

## Conventions to match

- Keep the mock-fallback pattern; services never assume a backend exists.
- Use design tokens from `constants/theme.ts` (never hard-code colors/spacing).
- Reuse `components/ui/*` primitives; match the surrounding file's style and comment density.
- expo-router `Href` casts are used for dynamic routes; keep typed routes happy.
