# ingest-events

Supabase Edge Function (Deno) that fills the `events` table from several
layers — because Luma and Eventbrite official APIs only list events **you own**.

On a scheduled POST (`{}` or `{ "action": "ingest" }`) it upserts from:

1. **Official Eventbrite / Luma** — your org / your calendar (needs secrets)
2. **Unofficial Luma discover** — public `api.luma.com` JSON (tech + AI per city, no key)
3. **Discovery aggregator** — RapidAPI Google Events, **networking-keyword filtered**
4. **Host-connected calendars** — rows in `event_calendars` (public Luma calendar or Eventbrite org)

Re-running updates existing rows (`unique (source, source_id)`). Writes with the
service-role client (bypasses RLS).

The app also calls:

| `action` | Body | Result |
|---|---|---|
| `import` | `{ url }` | Paste a Luma/Eventbrite event (or calendar) URL |
| `resolve-luma` | `{ url }` | Classify a Luma URL as event vs calendar |
| `sync-luma-calendar` | `{ calendar_api_id }` | Pull upcoming events from one connected Luma calendar |

Response summary (ingest):

```json
{ "ingested": { "luma": 12, "eventbrite": 4, "luma_unofficial": 40, "discovery": 8, "calendars": 3 }, "errors": [] }
```

`null` means that source was skipped (secret not set). Per-source failures land
in `errors` without failing the whole run.

Apply `db/events-layered.sql` so native create, URL import, and connected
calendars have the columns/policies they need.

## Secrets

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.

| Secret / env         | Purpose | Required? |
| -------------------- | ------- | --------- |
| `EVENTBRITE_TOKEN`   | Eventbrite private token (your org, or URL import fallback) | only for official Eventbrite |
| `EVENTBRITE_ORG_ID`  | Your Eventbrite organization id | only for official Eventbrite |
| `LUMA_API_KEY`       | Luma Plus calendar key | only for *your* Luma calendar |
| `EVENTS_API_KEY`     | RapidAPI key for Real-Time Events Search | only for the Google aggregator |
| `LUMA_CITIES`        | Place slugs, default `sf,nyc,austin,london` | no |
| `LUMA_CATEGORIES`    | Discover categories, default `tech,ai` | no |
| `LUMA_UNOFFICIAL`    | Set to `0` to disable unofficial Luma | no |
| `EVENTS_CITIES`      | Aggregator cities | no |
| `EVENTS_QUERY`       | Aggregator keywords (default `networking meetup`) | no |

> **Eventbrite:** the public search API was shut down in 2019. Official ingest
> only lists events the token's organization owns. Members paste public event
> URLs or connect their own org token instead.
>
> **Unofficial Luma:** uses the same unauthenticated JSON endpoint as luma.com
> (`/discover/get-paginated-events`). It can change or start requiring auth
> without notice. Turn it off with `LUMA_UNOFFICIAL=0`.

## Deploy

```bash
supabase functions deploy ingest-events
```

## Set the secrets

```bash
supabase secrets set \
  EVENTBRITE_TOKEN=your_private_token \
  EVENTBRITE_ORG_ID=123456789012 \
  LUMA_API_KEY=your_luma_key
```

## Run it once

```bash
curl -i -X POST \
  https://<PROJECT_REF>.supabase.co/functions/v1/ingest-events \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json"
```

`<PROJECT_REF>` is your project ref (Dashboard → Project Settings → General).
`<SUPABASE_ANON_KEY>` is under Project Settings → API.

## Schedule it (run periodically)

Ingestion should run on a schedule (e.g. hourly). Options:

**A. Dashboard — Integrations → Cron.** Create a cron job that invokes the
function's HTTP endpoint on your schedule. Simplest, no SQL.

**B. `pg_cron` + `pg_net` via SQL** (run in the SQL editor). Enable the
`pg_cron` and `pg_net` extensions first (Database → Extensions), then:

```sql
select
  cron.schedule(
    'ingest-events-hourly',
    '0 * * * *',                    -- top of every hour
    $$
    select net.http_post(
      url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/ingest-events',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer <SUPABASE_SERVICE_ROLE_KEY>'
      ),
      body    := '{}'::jsonb
    );
    $$
  );
```

Use the **service-role key** (not the anon key) for the scheduled invocation.
Store it as a Vault secret rather than inlining it if your project supports it.

To remove the schedule: `select cron.unschedule('ingest-events-hourly');`

## Field-mapping caveats

- **Luma:** verify field names against the current Luma public API docs — the
  response shape has changed over time. The function reads `entries[].event`
  with `{ api_id, name, cover_url, start_at, geo_address_info: { address, city } }`
  and defaults defensively (venue → `'Virtual'`, price → `'Free'`).
- **Eventbrite:** `price` is `'Free'` when `ticket_availability.is_free` is true,
  otherwise `'See tickets'` (the API doesn't return a single clean price).
  `host` is only populated if you add `&expand=organizer`; it's left blank
  otherwise to avoid an extra request per event.
