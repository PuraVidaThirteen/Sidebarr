# Contributing to Sidebarr

Thanks for being here. This is the real code behind the Sidebarr app, so a fix
you send can end up on people's phones. Read [ARCHITECTURE.md](ARCHITECTURE.md)
for the map of the codebase, then come back here.

## The big idea: it runs with no accounts and no keys

Every service has a mock fallback. `src/services/supabase/client.ts` exports
`supabase` as `null` when the backend isn't configured, and every service checks
for that and returns mock data instead. So this is all you need:

```bash
git clone <this repo>
cd sidebarr
npm install
npx expo start        # press w for web, i for iOS, a for Android
```

Tap any sign-in button and you're in the app with a demo profile. No Supabase
project, no OpenAI key, no Apple account.

## How to add a feature

Build it against the mock first, then wire the backend.

1. Add the mock data in `src/data/mock.ts`, or in the matching
   `src/services/data/*.ts` file.
2. Make the UI work against the mock.
3. Wire the Supabase path, with the fallback at the top of the service function:

   ```ts
   export async function getThings(): Promise<Thing[]> {
     if (!supabase) return MOCK_THINGS;
     // ...the live query
   }
   ```

`src/services/data/people.ts` is the reference example. Services never assume a
backend exists. If you add a field that calls an outside API, follow
`places.ts` and `companies.ts`: use a keyless API, fall back to a bundled list
on any error, and never throw.

## What I'll merge

Yes, please:

- Bug fixes
- Tests, especially for pure functions
- Cleaning up mock fallbacks that are missing or broken
- Docs, typos and translations
- Scoped features. Open an issue first so we agree on the shape.

Probably not:

- Changes to the product's direction
- New sign-in providers without an issue first
- Refactors that only change style

If you're not sure, open an issue and ask before you write the code.

## Dev loop

```bash
npm install
cp .env.example .env    # optional: leave it blank to stay on mock data
npx expo start
```

To run against a live backend, fill in `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env` with your own Supabase project. The
SQL is in `db/` and the edge functions are in `supabase/functions/` (see the
README there).

Checks:

```bash
npx tsc --noEmit        # typecheck
npx expo lint           # lint
npm run test:gathering  # one test, via its npm script
npx tsx src/utils/format.test.ts   # every other test runs the same way
```

To run every test: `for t in $(git ls-files 'src/**/*.test.ts'); do npx tsx "$t" || break; done`

### EAS builds

You don't need EAS for local development. `app.json` points at the production
EAS project (`owner` and `extra.eas.projectId`), so an EAS build from a fork will
fail. To build your own, set your own `owner` and `projectId` locally and don't
commit that change.

## Pull request checklist

- [ ] `npx tsc --noEmit` passes
- [ ] `npx expo lint` passes
- [ ] New pure functions have tests
- [ ] No new dependencies, unless the PR explains why
- [ ] No new `console.log`
- [ ] Uses the design system in `src/constants/theme.ts`: no inline colors

## Contributor License Agreement

Before your first PR is merged, you'll be asked to sign the [CLA](CLA.md) through
CLA Assistant. A bot comments on the PR with a link; it takes a minute. You sign
once, and it covers all your future PRs.

The CLA lets PuraVidaSoftware, LLC ship your code in the App Store and Google Play,
which the AGPL alone doesn't allow. You keep the copyright to your work.

## Conduct and security

Be decent: see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Found a security
problem? Don't open an issue. See [SECURITY.md](SECURITY.md).
