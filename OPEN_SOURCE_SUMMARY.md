# Open-source prep: summary

Branch `prep/open-source`, 13 commits on top of `main` (cf47e3e). Nothing has been
pushed, no PR is open, and nothing is merged.

## Checks

- `npx tsc --noEmit`: clean
- `npx expo lint`: clean
- All 11 test files pass, including the 7 the brief named.
- Web app in mock mode: welcome → Get started → a demo provider lands on `/discover`.

## Task 0: git history audit

The brief's search patterns matched, but none of the matches is a secret value. You
chose to keep the history. Details are in `SECRETS_AUDIT.md`, which is gitignored and
sits only in this worktree.

- The matches were placeholders (`sk-...`, `sk_test_...`), the name
  `SUPABASE_SERVICE_ROLE_KEY`, and the path to the Apple `.p8` key file.
- `.env`, `.support-login.local` and the `.p8` key were never committed.

Still in history, and public once the repo is: the App Store Connect key ID and issuer
ID (useless without the `.p8`), paths on your Mac, and `supabase/.temp/` (the project
ref, organization ID, and a pooler URL with no password).

## Files

**Created**
- `LICENSE`: AGPL-3.0, unmodified from gnu.org
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`
- `.github/ISSUE_TEMPLATE/bug_report.md`, `.github/ISSUE_TEMPLATE/feature_request.md`,
  `.github/ISSUE_TEMPLATE/config.yml`, `.github/PULL_REQUEST_TEMPLATE.md`
- `docs/android-setup.md`, `docs/releasing.md`
- `scripts/eas-submit.mjs`, run as `npm run submit:ios`
- `assets/screenshots/discover-light.png`, `assets/screenshots/discover-dark.png`
- `OPEN_SOURCE_SUMMARY.md` (this file)

**Renamed**
- `AGENT_HANDOFF.md` → `ARCHITECTURE.md`, then reworded for contributors
- `legal/gathering-privacy-policy.html` → `legal/sidebarr-privacy-policy.html`
- `legal/gathering-terms-of-service.html` → `legal/sidebarr-terms-of-service.html`

**Changed substantially**
- `README.md`: rewritten
- `eas.json`: the App Store Connect key details are gone; `ascAppId` stays
- `scripts/support-login.mjs` and `store/asc.mjs`: the Apple key comes from `EXPO_ASC_*` in `.env`
- `store/capture-store.mjs` and `store/compose-store.py`: paths relative to the script
- `.gitignore`: `supabase/.temp/` is no longer tracked (the files stay on disk)

**Small edits**
- Product name in comments: `theme.ts`, `logo.tsx`, `assembly-header.tsx`, `types.ts`,
  `auth/types.ts`, `supabase-auth.ts`, `events.ts`, the edge functions and their README.
- The match-agent system prompt.
- On screen: the default headline is now "New to Sidebarr", and the logo wordmark says Sidebarr.
- Comments in `db/*.sql` (no SQL changed), `db/README.md`, and the `.env.example` header.
- `package.json` and `package-lock.json`: the name and the license.
- `scripts/export-legal-html.ts`: the new legal file names.

## Decisions the brief didn't settle

- **The Apple key lives in your local `.env`.** It's stored as `EXPO_ASC_KEY_ID`,
  `EXPO_ASC_ISSUER_ID` and `EXPO_ASC_API_KEY_PATH`: the names EAS itself uses. EAS
  doesn't read `.env` on its own, so `npm run submit:ios` loads it first;
  `support-login.mjs` and `store/asc.mjs` read the same three. The worktree's `.env`
  is a link to the main checkout's, so there's one copy. `.env` is gitignored.
- **`ascAppId` stays in `eas.json`.** The brief dropped it, but it's public (it's in the
  App Store URL) and submission needs it.
- **Release steps moved to `docs/releasing.md`.** The new README has no place for
  them, and they were worth keeping.
- **The old README's v1 feature list, architecture tree and roadmap were dropped.**
  `ARCHITECTURE.md` covers the code, and the roadmap was out of date.
- **The legal URLs stay `puravidasoftware.tech/gathering-*`.** Those are the live
  pages that the app and store listings link to. Only the local file names changed.
- **`LICENSE` has no copyright line,** because the AGPL text doesn't take one at the top.
- **The screenshots came from headless Chrome** at iPhone size with a demo session, so
  light and dark mode could both be captured. The capture script was a throwaway and
  isn't in the repo.
- **The route is `/discover`, but the tab there is labeled "People".** The separate
  "Discover" tab is a different screen. I treated the brief's "Discover tab" as
  `/discover`.

## Changed after the brief, at your request

The brief said not to change text on screen. You asked for these anyway:
- The default headline is "New to Sidebarr". Members who already saved "New to
  Network" to their profile keep it until they edit it.
- The unused `Wordmark` component says Sidebarr.

## Left alone

- **Identifiers that stay by design:**
  - `'network'` as an event-source value (in the database enum and the code), and the
    `network.session.v1` storage key.
  - The `gather://` scheme, the bundle IDs, and `slug: "gather"`.
  - The mock email `alex@networkapp.io`.
- **A mismatch with the brief:** the Android package in `app.json` is
  `com.puravidasoftware.sidebarr`, not `com.puravidasoftware.gather`. I left it as it is.

## TODOs for you

These need you; they can't be done from code.

1. **Legal review.** Read the privacy policy's data practices and sub-processors
   (OpenAI and others) yourself before going public. I didn't edit them.
2. **Email addresses.** Create `security@sidebarr.app` and `conduct@sidebarr.app`,
   or forward them to you.
3. **CLA Assistant.** Set it up; `CONTRIBUTING.md` and the README already mention it.
4. **Repo name.** `.github/ISSUE_TEMPLATE/config.yml` assumes the public repo is
   `PuraVidaThirteen/Sidebarr`. Change it if it isn't.
5. **Supabase project name.** Rename "Network v1" to Sidebarr in the Supabase dashboard,
   under Project Settings → General.
6. **Cleanup once you've reviewed:**
   - The worktree's `node_modules` and `.env` are links to the main checkout's. The
     repo's shared `.git/info/exclude` has an extra `node_modules` line.
   - Remove the worktree with `git worktree remove ../Sidebarr-open-source`.
