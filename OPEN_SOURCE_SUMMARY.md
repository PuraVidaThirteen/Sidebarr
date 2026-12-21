# Open-source prep: summary

Branch `prep/open-source`, 12 commits on top of `main` (cf47e3e). Nothing has been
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
- `assets/screenshots/discover-light.png`, `assets/screenshots/discover-dark.png`
- `OPEN_SOURCE_SUMMARY.md` (this file)

**Renamed**
- `AGENT_HANDOFF.md` → `ARCHITECTURE.md`, then reworded for contributors
- `legal/gathering-privacy-policy.html` → `legal/sidebarr-privacy-policy.html`
- `legal/gathering-terms-of-service.html` → `legal/sidebarr-terms-of-service.html`

**Changed substantially**
- `README.md`: rewritten
- `eas.json`: the `submit.production.ios` block replaced as the brief specified
- `scripts/support-login.mjs` and `store/asc.mjs`: the Apple key comes from environment variables
- `store/capture-store.mjs` and `store/compose-store.py`: paths relative to the script
- `.gitignore`: `supabase/.temp/` is no longer tracked (the files stay on disk)

**Small edits**
- Product name in comments: `theme.ts`, `logo.tsx`, `assembly-header.tsx`, `types.ts`,
  `auth/types.ts`, `supabase-auth.ts`, `events.ts`, and the edge function headers.
- The match-agent system prompt.
- `db/schema.sql` line 1 and `db/README.md`.
- `package.json` and `package-lock.json`: the name and the license.
- `scripts/export-legal-html.ts`: the new legal file names.

## Decisions the brief didn't settle

- **Apple key details beyond `eas.json`.** You agreed to take them out of the two
  scripts too. Both now read `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_KEY_PATH`;
  `support-login.mjs` also reads them from `.env`. Add those three to your local `.env`
  to keep using it.
- **`eas.json` also lost `ascAppId`.** The brief's replacement block leaves it out.
  `eas submit` will now ask for the key and app, or read them from EAS's own
  environment variables.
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

## Left alone and flagged

**Text on screen (the rule was not to change it)**
- `src/components/brand/logo.tsx`: the `Wordmark` component renders "Network". Nothing
  imports it.
- The default profile headline "New to Network", in `src/services/auth/types.ts:26`
  and `src/services/auth/supabase-auth.ts:42,67,153`. New members can see it.

**Outside the brief's limits**
- `.env.example` line 1 says "Gather — configuration". The brief said not to touch the file.
- Other `db/*.sql` headers still say "Network —", and so does `db/schema.sql:102`. The
  brief allowed only the one comment change.

**Identifiers that stay by design**
- `'network'` as an event-source value (in the database enum and the code), and the
  `network.session.v1` storage key.
- The `gather://` scheme, the bundle IDs, and `slug: "gather"`.
- The mock email `alex@networkapp.io`.

**A mismatch with the brief**
- The Android package in `app.json` is `com.puravidasoftware.sidebarr`, not
  `com.puravidasoftware.gather`. I left it as it is.

## TODOs for you

1. **Legal review.** Read the privacy policy's data practices and sub-processors
   (OpenAI and others) yourself before going public. I didn't edit them.
2. **Email addresses.** Choose the security contact in `SECURITY.md` (there's a TODO
   comment) and set up `security@sidebarr.app` and `conduct@sidebarr.app`.
3. **App Store Connect key.** Configure it for `eas submit` (see `docs/releasing.md`).
4. **Issue template.** Replace `<owner>` in `.github/ISSUE_TEMPLATE/config.yml` once
   the repo exists.
5. **CLA Assistant.** Set it up; `CONTRIBUTING.md` and the README already mention it.
6. **Roadmap.** `CONTRIBUTING.md` invites "scoped features from the roadmap", but there
   isn't a public one yet. Issues or a GitHub Project would do.
7. **Supabase project name.** It's still "Network v1" in the dashboard, which only
   shows in `supabase/.temp/`, now untracked.
8. **Cleanup once you've reviewed:**
   - The worktree's `node_modules` is a symlink to the main checkout. It's ignored
     through the repo's shared `.git/info/exclude`, where I added a `node_modules` line.
   - Remove the worktree with `git worktree remove ../Sidebarr-open-source`.
