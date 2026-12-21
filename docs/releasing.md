# Releasing

These steps are for the production app and need the owner's Expo, App Store and
Google Play accounts. Contributors don't need them.

## App Store release

Needed for new native packages, permissions, the icon or name, and Expo upgrades.
Bump `version` in `app.json`, then:

```bash
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

`eas.json` doesn't hold the App Store Connect API key. Provide it as described in
https://docs.expo.dev/submit/ios/.

## Over-the-air update

For fixes to screens, wording and logic, from version 1.0.5 on:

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

## Try an update in TestFlight first

The `testflight` build profile makes an app that listens to its own channel, so App Store users
don't get what you send it. Don't release that build.

```bash
npm run ota:testflight -- --message "What changed"   # only the TestFlight build gets it
npm run ota:promote                                   # send that same update to everyone
```

## Database

Run new files in `db/` before sending code that needs them.
`bash db/find-people.test.sh` checks `find-people.sql` on a local Postgres.

## Store scripts

`scripts/support-login.mjs` and `store/asc.mjs` call App Store Connect. They read the API key
from `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_KEY_PATH` (the `.p8` file);
`support-login.mjs` also reads them from `.env`.
