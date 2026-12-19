# Network

**Networking, reimagined.** Network pulls the people, events, and conversations
that grow your career into one experience. Individual networking is the core:
smart, goal-aligned matches — not just a list of job titles — plus curated
networking events (with Luma & Eventbrite sourcing planned) and real
relationship-building on top.

This is the first version: a polished, fully navigable iOS + Android app built
with Expo + React Native. Auth and data are mocked so the entire experience is
explorable end-to-end today, with the seams left exactly where real backends
plug in.

---

## Running the app

Requires Node 20+ and the Expo tooling (installed via `npx`).

```bash
npm install
npx expo start          # then press i (iOS), a (Android), or w (web)

# platform shortcuts
npm run ios
npm run android
npm run web
```

- **iOS**: needs Xcode + the iOS Simulator (or Expo Go on a device).
- **Android**: needs the Android SDK + an emulator (or Expo Go on a device).
- **Web**: opens in the browser — good for quick UI iteration.

### Android emulator (this machine is already set up)

The Android SDK, an AVD (`Network_Pixel`, Pixel 7 / API 35 arm64), and Expo Go
are installed. To run:

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"
export ANDROID_SDK_ROOT="$HOME/Library/Android/sdk"
export JAVA_HOME="/opt/homebrew/opt/openjdk@17"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"

emulator -avd Network_Pixel &     # boot the emulator
npx expo start --android          # installs Expo Go + opens the app
```

Add the four `export` lines to your `~/.zshrc` to make them permanent. The SDK
was installed via Homebrew (`openjdk@17`, `android-commandlinetools`); the
cmdline-tools are copied into `$ANDROID_HOME/cmdline-tools/latest` so
`avdmanager`/`sdkmanager` resolve the SDK root correctly.

The app boots into the sign-in flow. Tap **any** provider (or "Continue with
email") to enter — sign-in is mocked, so all five options land you in the app
with a demo profile. The session persists across restarts; sign out from the
Profile tab.

## Releasing

**App Store release.** Needed for new native packages, permissions, the icon or name, and Expo upgrades.
Bump `version` in `app.json`, then:

```bash
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

**Over-the-air update.** For fixes to screens, wording and logic, from version 1.0.5 on:

```bash
npm run ota:production -- --message "What changed"
```

- An update only reaches apps built with the same `runtimeVersion` as `app.json`. It names the app
  version whose native parts this code needs, so it can be older than `version`.
- If a native package, permission or Expo upgrade has been added, don't send an update. Set
  `runtimeVersion` to the new `version` and do an App Store release instead.
- The app checks when it opens, downloads in the background, and shows the update the next time
  it is opened.
- To undo an update, run `npx eas-cli update:rollback`.

**Try an update in TestFlight first.** The `testflight` build profile makes an app that listens to
its own channel, so App Store users don't get what you send it. Don't release that build.

```bash
npm run ota:testflight -- --message "What changed"   # only the TestFlight build gets it
npm run ota:promote                                   # send that same update to everyone
```

**Database.** Run new files in `db/` before sending code that needs them.
`bash db/find-people.test.sh` checks `find-people.sql` on a local Postgres.

## Quality gates

```bash
npx tsc --noEmit        # typecheck (clean)
npx expo lint           # lint (clean)
```

The whole app was verified end-to-end in a real browser (Welcome → Sign-in →
Discover → Events → Network → Profile → detail screens) with zero runtime
errors.

---

## What's in v1

**Auth / onboarding**
- Welcome screen with the product story.
- Sign-in with **Google, LinkedIn, GitHub, Apple, and email** — each styled with
  its brand treatment (Apple as the solid HIG button; email as a magic-link form).
- Persisted sessions and route guards (`(auth)` vs `(app)` groups).

**The networking experience** (bottom tabs)
- **Discover** — a feed of goal-aligned people with a match score, the *reason*
  they were surfaced, shared interests, mutual connections, and Connect / Skip.
  Filter by interest.
- **Events** — networking events with cover art, source badges (Luma /
  Eventbrite / Network), date, venue, attendee stacks, and RSVP. Filter by source.
- **Network** — incoming requests (accept / ignore), pending sends, and your
  connections, with live counts.
- **Profile** — identity, interests, settings, and the provider you signed in
  with. Sign out here.
- **Detail screens** for a person (why you match, what they're open to, connect /
  message) and an event (agenda, who's going, RSVP).

Everything is built on a single design system (`src/constants/theme.ts`) with
full **light & dark mode** and safe-area/tablet-aware layouts.

---

## Architecture

```
src/
  app/                      # expo-router (file-based routing, typed routes)
    _layout.tsx             # providers (SafeArea, Gesture, Auth, Theme) + Stack
    index.tsx               # redirect based on session
    (auth)/                 # welcome, sign-in, email  (guarded: signed-out only)
    (app)/                  # discover, events, connections, profile  (tabs; guarded)
    person/[id].tsx         # person detail
    event/[id].tsx          # event detail
  components/
    ui/                     # design-system primitives (Text, Button, Card, Avatar,
                            #   Tag, TextField, Screen, SectionHeader)
    auth/provider-button    # the social/email sign-in button
    brand/logo              # the Network mark + wordmark
    person-card, event-card, connection-row, avatar-stack
  constants/theme.ts        # colors (light/dark), type ramp, spacing, radius
  context/auth.tsx          # AuthProvider — session + the 5 sign-in methods
  data/                     # types + mock people / events / connections
  hooks/                    # useTheme / useScheme
  utils/format.ts           # date & string helpers
```

### Authentication / OAuth

The real provider flows are wired up in `src/context/auth.tsx` + `src/services/auth/`,
driven by config in `src/config/auth.ts` (read from `EXPO_PUBLIC_*` env vars).
**Every provider falls back to a demo sign-in when it isn't configured**, so the
app runs today; the moment you add credentials, that provider goes live.

| Provider | How it works | Needs |
|---|---|---|
| **Google** | `expo-auth-session` → Google userinfo, fully client-side | client IDs; a dev build |
| **Apple** | `expo-apple-authentication` (native, iOS only) | a dev build (entitlement) |
| **GitHub** | auth code → **backend** `/auth/github` exchange (secret) | client id + backend |
| **LinkedIn** | auth code → **backend** `/auth/linkedin` exchange (secret) | client id + backend |
| **Email** | magic link / OTP via **backend** (+ a completion screen — TODO) | backend |

To configure: `cp .env.example .env`, fill in the client IDs / backend URL, and
restart `expo start` (env is read at build time). Two caveats:

1. **A dev build is required** to actually exercise Google/Apple — Expo Go can't
   register the custom URL scheme / Apple entitlement. Run `npx expo run:ios` /
   `npx expo run:android` (needs CocoaPods for iOS). Until then the mock runs.
2. **Client secrets never ship in the app.** GitHub, LinkedIn, and email exchange
   through the backend (`src/services/auth/backend.ts`), which is being designed
   in the separate backend thread. Those endpoints (`/auth/github`,
   `/auth/linkedin`, `/auth/email/start`) are the client-side contract.

For iOS Google sign-in you also add the reversed iOS client id as a URL scheme
(via `app.json` `ios.infoPlist.CFBundleURLTypes` or the Google config plugin).

- **`src/data/`** defines `Person`, `NetworkEvent`, `Connection`, and `User`.
  `NetworkEvent.source` already models `luma | eventbrite | network`, so wiring
  the Luma / Eventbrite ingestion is a matter of mapping their API responses to
  `NetworkEvent` and replacing the mock arrays with fetched data.

---

## Roadmap (next up)

- Auth backend: token exchange for GitHub/LinkedIn + email OTP, and the email
  completion screen (client-side OAuth wiring is already in place).
- Luma / Eventbrite event ingestion and a personalized recommendation engine.
- Messaging and post-connection follow-ups (the "what we do after networking"
  layer).
- Search, notifications, and profile editing (screens are stubbed with the UI in
  place).
