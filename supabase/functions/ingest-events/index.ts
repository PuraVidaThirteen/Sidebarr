// Network — event ingestion agent (Supabase Edge Function, Deno)
//
// Fetches networking events from Luma and Eventbrite and upserts them into the
// app's `events` table via the service-role client (bypasses RLS so inserts
// work). The app's Events tab reads that table directly, so ingested events
// appear with no app change. Re-running updates existing rows instead of
// duplicating, keyed on the table's `unique (source, source_id)` constraint.
//
// Deploy:   supabase functions deploy ingest-events
// Secrets:  supabase secrets set EVENTBRITE_TOKEN=... EVENTBRITE_ORG_ID=... LUMA_API_KEY=...
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected into every edge function.

import { createClient } from 'npm:@supabase/supabase-js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Shape of a row in the `events` table (see db/schema.sql). `source_id` is used
// with `title` etc.; the upsert conflict target is (source, source_id).
type EventRow = {
  source: 'luma' | 'eventbrite' | 'network' | 'discovery';
  source_id: string;
  title: string;
  host: string;
  cover_url: string | null;
  starts_at: string;
  venue: string | null;
  city: string | null;
  format: 'In person' | 'Virtual' | 'Hybrid';
  price: string;
  tags: string[];
  url: string | null; // external register/details link
};

// ---------------------------------------------------------------------------
// Eventbrite
// ---------------------------------------------------------------------------
// NOTE: Eventbrite's public event *search* API was deprecated years ago. The
// supported path for a token is listing events for an organization you own:
//   GET /v3/organizations/{org_id}/events/
// Confirm your org id at https://www.eventbrite.com/account-settings/apps
// (Organizations) and the private token at the same page.
async function fetchEventbrite(): Promise<EventRow[]> {
  const token = Deno.env.get('EVENTBRITE_TOKEN');
  const orgId = Deno.env.get('EVENTBRITE_ORG_ID');
  if (!token || !orgId) return [];

  const url =
    `https://www.eventbriteapi.com/v3/organizations/${orgId}/events/` +
    `?status=live&expand=venue,ticket_availability`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Eventbrite ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const events: any[] = data?.events ?? [];

  return events
    .filter((e) => e?.id && e?.start?.utc)
    .map((e): EventRow => {
      // ticket_availability rarely gives a clean single price; treat a fully
      // free event as 'Free' and otherwise point the user at the ticket page.
      const isFree = e?.ticket_availability?.is_free === true;
      return {
        source: 'eventbrite',
        source_id: String(e.id),
        title: e?.name?.text ?? 'Untitled event',
        // Organizer name isn't in this payload without &expand=organizer;
        // leave blank rather than make an extra call per event.
        host: e?.organizer?.name ?? '',
        cover_url: e?.logo?.url ?? null,
        starts_at: e.start.utc,
        venue: e?.venue?.name ?? null,
        city: e?.venue?.address?.city ?? null,
        format: e?.online_event ? 'Virtual' : 'In person',
        price: isFree ? 'Free' : 'See tickets',
        tags: [],
        url: e?.url ?? null,
      };
    });
}

// ---------------------------------------------------------------------------
// Luma
// ---------------------------------------------------------------------------
// NOTE: verify these field names against the current Luma public API docs —
// the shape has changed over time. As of writing:
//   GET https://public-api.lu.ma/public/v1/calendar/list-events
//   header: x-luma-api-key: <key>
//   -> { entries: [{ event: { api_id, name, cover_url, start_at, timezone,
//                             geo_address_info?: { address, city, ... } } }] }
// Get the key from your Luma calendar: Settings → Options → API (Luma Plus).
async function fetchLuma(): Promise<EventRow[]> {
  const key = Deno.env.get('LUMA_API_KEY');
  if (!key) return [];

  const res = await fetch('https://public-api.lu.ma/public/v1/calendar/list-events', {
    headers: { 'x-luma-api-key': key },
  });
  if (!res.ok) {
    throw new Error(`Luma ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const entries: any[] = data?.entries ?? [];

  return entries
    .map((entry) => entry?.event ?? entry) // tolerate either {event:{...}} or a flat event
    .filter((e) => e?.api_id && e?.start_at)
    .map((e): EventRow => {
      const geo = e?.geo_address_info;
      const hasVenue = !!geo;
      return {
        source: 'luma',
        source_id: String(e.api_id),
        title: e?.name ?? 'Untitled event',
        host: e?.host?.name ?? '',
        cover_url: e?.cover_url ?? null,
        starts_at: e.start_at,
        venue: geo?.address ?? (hasVenue ? null : 'Virtual'),
        city: geo?.city ?? null,
        format: hasVenue ? 'In person' : 'Virtual',
        price: 'Free',
        tags: [],
        url: e?.url ? `https://lu.ma/${e.url}` : null,
      };
    });
}

// ---------------------------------------------------------------------------
// Broad discovery via Real-Time Events Search (RapidAPI)
// ---------------------------------------------------------------------------
// Aggregates Google's event results (Eventbrite, Meetup, local sites…), so it
// returns events across the web — not just ones you own. Set EVENTS_API_KEY to
// your RapidAPI key for "Real-Time Events Search". Optional tuning:
//   EVENTS_CITIES  comma list of cities (default: a few major metros)
//   EVENTS_QUERY   keywords (default: "networking")
// Get the key: https://rapidapi.com/OpenWeb-Ninja/api/real-time-events-search
async function fetchDiscovery(): Promise<EventRow[]> {
  const key = Deno.env.get('EVENTS_API_KEY');
  if (!key) return [];
  const host = 'real-time-events-search.p.rapidapi.com';
  const cities = (Deno.env.get('EVENTS_CITIES') ?? 'San Francisco,New York,Austin,London')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const keywords = Deno.env.get('EVENTS_QUERY') ?? 'networking';

  const out: EventRow[] = [];
  for (const city of cities) {
    const query = `${keywords} events in ${city}`;
    const url = `https://${host}/search-events?query=${encodeURIComponent(query)}&date=month&is_virtual=false&start=0`;
    const res = await fetch(url, { headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': host } });
    if (!res.ok) throw new Error(`discovery ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const items: any[] = data?.data ?? [];
    for (const e of items) {
      const id = e?.event_id ?? e?.link;
      const start = e?.start_time_utc ?? e?.start_time;
      if (!id || !start) continue;
      const venue = e?.venue ?? {};
      out.push({
        source: 'discovery',
        source_id: String(id),
        title: e?.name ?? 'Untitled event',
        host: venue?.name ?? e?.publisher ?? '',
        cover_url: e?.thumbnail ?? null,
        starts_at: new Date(start).toISOString(),
        venue: venue?.name ?? null,
        city: venue?.city ?? city,
        format: e?.is_virtual ? 'Virtual' : 'In person',
        price: 'See details',
        tags: [keywords],
        url: e?.link ?? null,
      });
    }
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const errors: string[] = [];
  const ingested: Record<string, number | null> = { luma: null, eventbrite: null, discovery: null };

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceKey) {
      return new Response(
        JSON.stringify({ error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set' }),
        { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
      );
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    // Upsert one source's rows, keyed on the (source, source_id) unique index so
    // re-running updates existing events rather than duplicating them.
    async function upsert(rows: EventRow[]): Promise<number> {
      if (!rows.length) return 0;
      const { error } = await supabase
        .from('events')
        .upsert(rows, { onConflict: 'source,source_id', ignoreDuplicates: false });
      if (error) throw new Error(error.message);
      return rows.length;
    }

    // Each source runs independently — one failing source never kills the other.
    try {
      const token = Deno.env.get('EVENTBRITE_TOKEN');
      const orgId = Deno.env.get('EVENTBRITE_ORG_ID');
      if (!token || !orgId) {
        errors.push('eventbrite: skipped (EVENTBRITE_TOKEN / EVENTBRITE_ORG_ID not set)');
      } else {
        ingested.eventbrite = await upsert(await fetchEventbrite());
      }
    } catch (e) {
      errors.push(`eventbrite: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      if (!Deno.env.get('LUMA_API_KEY')) {
        errors.push('luma: skipped (LUMA_API_KEY not set)');
      } else {
        ingested.luma = await upsert(await fetchLuma());
      }
    } catch (e) {
      errors.push(`luma: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      if (!Deno.env.get('EVENTS_API_KEY')) {
        errors.push('discovery: skipped (EVENTS_API_KEY not set)');
      } else {
        ingested.discovery = await upsert(await fetchDiscovery());
      }
    } catch (e) {
      errors.push(`discovery: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    return new Response(JSON.stringify({ ingested, errors }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'unknown', ingested, errors }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
    );
  }
});
