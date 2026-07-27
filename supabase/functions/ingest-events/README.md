# ingest-events

Supabase Edge Function (Deno) that ingests networking events from **Luma** and
**Eventbrite** into the app's Postgres `events` table.

On each POST it fetches events from whichever sources are configured, maps them
to `events` rows, and **upserts** them using the table's `unique (source,
source_id)` constraint (`onConflict: 'source,source_id'`). Re-running updates
existing events instead of creating duplicates. It writes with the service-role
client, so it bypasses RLS.

Response summary:

```json
{ "ingested": { "luma": 12, "eventbrite": 4 }, "errors": [] }
```

A value of `null` for a source means it was skipped (secrets not set). Any
per-source failure is captured in `errors` without failing the whole run.

The app's **Events** tab already reads directly from the `events` table, so
ingested events show up automatically — no app change required.

## Required secrets

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically into
every edge function — you do **not** set these yourself. You do need:

| Secret               | Purpose                          | Where to get it |
| -------------------- | -------------------------------- | --------------- |
| `EVENTBRITE_TOKEN`   | Eventbrite private OAuth token   | Eventbrite → Account Settings → Developer Links → API Keys (use the **private token**): https://www.eventbrite.com/account-settings/apps |
| `EVENTBRITE_ORG_ID`  | Your Eventbrite organization id  | Same page (Organizations), or `GET /v3/users/me/organizations/` with the token |
| `LUMA_API_KEY`       | Luma public API key (Luma Plus)  | Luma calendar → Settings → Options → API |

If a source's secrets are missing, that source is skipped (not an error) and
reported as `null` in the summary. So you can run with just one provider set.

> **Eventbrite note:** the public event *search* API is deprecated. This
> function uses the supported organization-events endpoint
> (`/v3/organizations/{org}/events/?status=live`), which lists events your token's
> organization owns.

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
