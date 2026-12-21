# Sidebarr

**Sidebarr — networking, reimagined.** An open-source iOS and Android app for
professional networking around shared goals.

<p>
  <img src="assets/screenshots/discover-light.png" alt="Sidebarr's People screen in light mode" width="300">
  <img src="assets/screenshots/discover-dark.png" alt="Sidebarr's People screen in dark mode" width="300">
</p>

## About this repo

This is the real code behind the Sidebarr app. I run the canonical instance on
the App Store and Google Play; the code is open so you can contribute, audit it,
and self-host it.

- [CONTRIBUTING.md](CONTRIBUTING.md): how to send a change
- [ARCHITECTURE.md](ARCHITECTURE.md): a map of the codebase

## Try it in 30 seconds

```bash
git clone <this repo>
cd sidebarr
npm install
npx expo start
```

Press `w` to open it in your browser, then tap any sign-in button. Every service
falls back to mock data when no backend is configured, so you don't need any
accounts or keys.

For iOS press `i` (needs Xcode), and for Android press `a` (see
[docs/android-setup.md](docs/android-setup.md)).

## The stack

- Expo SDK 57, React Native 0.86, TypeScript
- expo-router for file-based navigation
- Supabase: Postgres with pgvector, Auth, and Edge Functions

## Going live with a backend

Copy `.env.example` to `.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_ANON_KEY` from your own Supabase project, then restart
`npx expo start`. Run the SQL in `db/` in the Supabase SQL editor (see
[db/README.md](db/README.md)). The edge functions for AI matching, event
ingestion and the rest are described in
[supabase/functions/README.md](supabase/functions/README.md).

## License

[AGPL-3.0](LICENSE). If you run a modified version for users over a network, you
must offer them its source code under the same license.

## Contributing

Bug reports and pull requests are welcome; start with
[CONTRIBUTING.md](CONTRIBUTING.md). Before your first PR is merged, you'll be
asked to sign the [Contributor License Agreement](CLA.md) through CLA Assistant.
