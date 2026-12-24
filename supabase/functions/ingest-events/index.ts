// Sidebarr — event ingestion (Supabase Edge Function, Deno)
//
// Layered sources:
//   1. Official Luma / Eventbrite  — events you own (calendar key / org token)
//   2. Unofficial Luma discover    — public city/category JSON luma.com uses
//   3. Discovery aggregator        — Google Events via RapidAPI, networking-only
//   4. Host-connected calendars    — event_calendars rows (Luma public cal, EB org)
//
// POST {} or { action: 'ingest' }           scheduled full ingest
// POST { action: 'import', url }            one Luma/Eventbrite URL (or calendar)
// POST { action: 'resolve-luma', url }      classify a Luma URL (event vs calendar)
// POST { action: 'sync-luma-calendar', calendar_api_id }
//
// Deploy:  supabase functions deploy ingest-events
// Secrets: EVENTBRITE_TOKEN, EVENTBRITE_ORG_ID, LUMA_API_KEY, EVENTS_API_KEY
// Optional: LUMA_CITIES=sf,nyc,austin,london  LUMA_CATEGORIES=tech,ai
//           LUMA_UNOFFICIAL=0 to disable unofficial Luma
//           EVENTS_CITIES  EVENTS_QUERY

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type EventRow = {
  source: 'luma' | 'eventbrite' | 'network' | 'discovery';
  source_id: string;
  title: string;
  host: string;
  /** Host's own write-up, plain text. Omitted when the source had none. */
  description?: string | null;
  cover_url: string | null;
  starts_at: string;
  venue: string | null;
  city: string | null;
  latitude?: number;
  longitude?: number;
  format: 'In person' | 'Virtual' | 'Hybrid';
  price: string;
  tags: string[];
  url: string | null;
  /** Real guest count from the source platform (Luma). Applied without clobbering. */
  source_attendee_count?: number | null;
  created_by?: string | null;
};

function numberOrNull(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

/**
 * Luma's public `guest_count` is 0 when a host hides the guest list, but the
 * real registered total lives in `ticket_types[].num_guests`. Take the largest
 * sensible signal so the count reflects actual attendance.
 */
function lumaGuestCount(root: any, e?: any): number | null {
  const tt = Array.isArray(root?.ticket_types) ? root.ticket_types : [];
  const sumGuests = tt.reduce((n: number, t: any) => n + (numberOrNull(t?.num_guests) ?? 0), 0);
  const best = Math.max(
    sumGuests,
    numberOrNull(root?.guest_count) ?? 0,
    numberOrNull(e?.guest_count) ?? 0,
    numberOrNull(root?.ticket_count) ?? 0,
  );
  return best > 0 ? best : null;
}

const PLACE_COORDS: Record<string, { lat: number; lon: number; city: string }> = {
  sf: { lat: 37.7749, lon: -122.4194, city: 'San Francisco' },
  nyc: { lat: 40.7128, lon: -74.006, city: 'New York' },
  austin: { lat: 30.2672, lon: -97.7431, city: 'Austin' },
  london: { lat: 51.5074, lon: -0.1278, city: 'London' },
  la: { lat: 34.0522, lon: -118.2437, city: 'Los Angeles' },
  seattle: { lat: 47.6062, lon: -122.3321, city: 'Seattle' },
  chicago: { lat: 41.8781, lon: -87.6298, city: 'Chicago' },
  boston: { lat: 42.3601, lon: -71.0589, city: 'Boston' },
  berlin: { lat: 52.52, lon: 13.405, city: 'Berlin' },
  singapore: { lat: 1.3521, lon: 103.8198, city: 'Singapore' },
};

const KEEP_NETWORKING =
  /\b(network|networking|meetup|mixer|founder|startup|cowork|co-work|demo(?:\s|-)night|pitch|career|professional|builder|hackathon|roundtable|happy hour|after.?hours|community|connect)\b/i;
const DROP_NOISE =
  /\b(concert|festival|tour dates|comedy|stand-?up|movie screening|nba|nfl|mlb|nhl|soccer|premier league|theatre|theater|rave|music festival|wrestling|circus)\b/i;

const FOCUS_RULES: { label: string; aliases: string[]; keywords: string[] }[] = [
  { label: 'AI / ML', aliases: ['ai / ml', 'ai/ml', 'ai', 'a.i.', 'ml'], keywords: ['artificial intelligence', 'machine learning', 'deep learning', 'neural', 'generative ai', 'genai', 'openai', 'anthropic', 'chatgpt', 'claude', 'mistral', 'copilot', 'llm', 'gpt'] },
  { label: 'Fintech', aliases: ['fintech', 'finance'], keywords: ['fintech', 'finance', 'banking', 'payments'] },
  { label: 'Design', aliases: ['design', 'designers'], keywords: ['design', 'figma', 'ux ', ' ui'] },
  { label: 'Founders', aliases: ['founders', 'founder'], keywords: ['founder', 'startup', 'ceo', 'co-founder', 'cofounder'] },
  { label: 'Product', aliases: ['product'], keywords: ['product manager', 'product lead', 'product '] },
  { label: 'Growth', aliases: ['growth', 'go-to-market'], keywords: ['growth', 'gtm', 'go-to-market'] },
  { label: 'Web3', aliases: ['web3', 'crypto'], keywords: ['web3', 'crypto', 'nft', 'blockchain', 'defi'] },
  { label: 'Climate', aliases: ['climate'], keywords: ['climate', 'sustainability'] },
  { label: 'Healthtech', aliases: ['healthtech', 'health'], keywords: ['healthtech', 'biotech', 'medtech', 'healthcare'] },
  { label: 'Marketing', aliases: ['marketing'], keywords: ['marketing', 'brand'] },
  { label: 'Engineering', aliases: ['engineering', 'engineers'], keywords: ['engineer', 'developer', 'infra', 'devops'] },
  { label: 'Investing', aliases: ['investing', 'investors'], keywords: ['investor', 'venture', ' vc', 'angel'] },
  { label: 'Sales', aliases: ['sales'], keywords: ['sales'] },
  { label: 'Community', aliases: ['community'], keywords: ['community', 'meetup', 'mixer', 'networking'] },
];
const SOURCE_NOISE = new Set(['luma', 'eventbrite', 'networking', 'network', 'discovery']);

function wordHit(blob: string, keyword: string): boolean {
  const k = keyword.trim().toLowerCase();
  if (k.length <= 4 || k.includes('.')) {
    const token = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${token}(?:[^a-z0-9]|$)`, 'i').test(blob);
  }
  return blob.includes(k);
}

function inferFocusTags(title: string, host: string, tags: string[] = []): string[] {
  const stored = tags.filter((t) => !SOURCE_NOISE.has(t.trim().toLowerCase()));
  const blob = `${title} ${host} ${stored.join(' ')}`.toLowerCase();
  const found: string[] = [];
  for (const rule of FOCUS_RULES) {
    const hit =
      stored.some((t) => rule.aliases.includes(t.trim().toLowerCase()) || t.trim().toLowerCase() === rule.label.toLowerCase()) ||
      rule.keywords.some((k) => wordHit(blob, k)) ||
      rule.aliases.some((a) => wordHit(blob, a));
    if (hit) found.push(rule.label);
  }
  return found;
}

function csvEnv(name: string, fallback: string): string[] {
  return (Deno.env.get(name) ?? fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function isNetworking(title: string, extra = ''): boolean {
  const t = `${title} ${extra}`;
  if (DROP_NOISE.test(t)) return false;
  return KEEP_NETWORKING.test(t);
}

function plainFromNode(node: any): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  const parts = Array.isArray(node.content) ? node.content.map(plainFromNode).filter((s: string) => s.trim()) : [];
  if (typeof node.text === 'string' && parts.length === 0) return node.text;
  if (node.type === 'bullet_list' || node.type === 'ordered_list') {
    return parts
      .map((part: string) =>
        part
          .split('\n')
          .map((line) => `• ${line.replace(/^•\s*/, '')}`)
          .join('\n'),
      )
      .join('\n');
  }
  if (node.type === 'list_item' || node.type === 'paragraph' || node.type === 'heading') return parts.join('');
  return parts.join('\n');
}

/** Luma sends a rich-text doc. Eventbrite and discovery send HTML or plain text. */
function plainText(raw: unknown): string | null {
  if (raw == null) return null;
  const text = (typeof raw === 'string'
    ? raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    : typeof raw === 'object'
      ? plainFromNode(raw)
      : ''
  )
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return null;
  return text.length > 4000 ? `${text.slice(0, 3999).trimEnd()}…` : text;
}

function venuePin(raw: any): { latitude?: number; longitude?: number } {
  const latitude = Number(raw?.latitude ?? raw?.lat);
  const longitude = Number(raw?.longitude ?? raw?.lng ?? raw?.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return {};
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return {};
  return { latitude, longitude };
}

function lumaHost(entry: any, event: any): string {
  const hosts = Array.isArray(entry?.hosts) ? entry.hosts : [];
  return hosts[0]?.name || entry?.calendar?.name || event.host?.name || '';
}

function lumaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const slug = raw.replace(/^https?:\/\/[^/]+\//, '');
  if (!slug) return null;
  return slug.startsWith('http') ? slug : `https://luma.com/${slug}`;
}

function lumaCity(geo: any): string | null {
  if (geo.city) return geo.city;
  return typeof geo.city_state === 'string' ? geo.city_state.split(',')[0] : null;
}

function lumaLocation(event: any): Pick<EventRow, 'venue' | 'city' | 'format' | 'latitude' | 'longitude'> {
  const geo = event.geo_address_info ?? {};
  const online = event.location_type === 'online';
  return {
    venue: geo.full_address || geo.address || geo.city_state || (online ? 'Virtual' : null),
    city: lumaCity(geo),
    ...venuePin(geo.place_coordinate ?? geo.coordinate ?? event.coordinate),
    format: online ? 'Virtual' : 'In person',
  };
}

function lumaPrice(ticket: any): string {
  if (ticket?.is_free === true) return 'Free';
  return ticket?.price ? String(ticket.price) : 'See details';
}

function lumaDetails(entry: any, event: any): Pick<EventRow, 'description' | 'source_attendee_count'> {
  const description = plainText(entry.description_mirror ?? event.description_mirror ?? entry.description ?? event.description);
  const guestCount = lumaGuestCount(entry, event);
  return {
    ...(description ? { description } : {}),
    ...(guestCount != null ? { source_attendee_count: guestCount } : {}),
  };
}

function lumaToRow(entry: any): EventRow | null {
  const event = entry?.event ?? entry;
  if (!event?.api_id) return null;
  const start = event.start_at ?? entry.start_at;
  if (!start) return null;
  return {
    source: 'luma',
    source_id: String(event.api_id),
    title: event.name ?? 'Untitled event',
    host: lumaHost(entry, event),
    ...lumaDetails(entry, event),
    cover_url: event.cover_url ?? null,
    starts_at: new Date(start).toISOString(),
    ...lumaLocation(event),
    price: lumaPrice(entry.ticket_info),
    tags: ['Luma'],
    url: lumaUrl(event.url),
  };
}

async function upsert(supabase: SupabaseClient, rows: EventRow[]): Promise<number> {
  if (!rows.length) return 0;
  const tagged = rows.map((row) => {
    const inferred = inferFocusTags(row.title, row.host, row.tags);
    const next: EventRow = { ...row, tags: inferred.length ? inferred : [] };
    if (!next.description) delete next.description;
    return next;
  });
  // Guest counts are applied as targeted updates so a later row that lacks one
  // never nulls a stored count. Keep them out of the upsert payload entirely.
  const counts = tagged
    .filter((row) => typeof row.source_attendee_count === 'number')
    .map((row) => ({ source: row.source, source_id: row.source_id, count: row.source_attendee_count as number }));
  const forUpsert = tagged.map(({ source_attendee_count: _drop, ...rest }) => rest);
  // Rows without a description must not null out a write-up already stored.
  const withDescription = forUpsert.filter((row) => row.description);
  const withoutDescription = forUpsert.filter((row) => !row.description);
  for (const batch of [withDescription, withoutDescription]) {
    if (!batch.length) continue;
    const { error } = await supabase.from('events').upsert(batch, {
      onConflict: 'source,source_id',
      ignoreDuplicates: false,
    });
    if (error) throw new Error(error.message);
  }
  await mapPool(counts, 6, async (c) => {
    await supabase
      .from('events')
      .update({ source_attendee_count: c.count })
      .eq('source', c.source)
      .eq('source_id', c.source_id);
  });
  return tagged.length;
}

async function mapPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await fn(current);
    }
  });
  await Promise.all(workers);
}

/** Discover listings omit the write-up and sometimes the guest count. The event endpoint has both. */
async function attachLumaDescriptions(rows: EventRow[]): Promise<void> {
  const missing = rows.filter(
    (row) =>
      row.source === 'luma' &&
      row.source_id.startsWith('evt-') &&
      (!row.description || row.source_attendee_count == null),
  );
  await mapPool(missing, 6, async (row) => {
    try {
      const res = await fetch(`https://api.luma.com/event/get?event_api_id=${encodeURIComponent(row.source_id)}`);
      if (!res.ok) return;
      const data = await res.json();
      const description = plainText(data?.description_mirror);
      if (description && !row.description) row.description = description;
      const guestCount = lumaGuestCount(data, data?.event);
      if (guestCount != null) row.source_attendee_count = guestCount;
    } catch {
      // The listing still saves. The about section stays empty until a later fetch.
    }
  });
}

// ---------------------------------------------------------------------------
// Official Eventbrite / Luma (events you own)
// ---------------------------------------------------------------------------
async function fetchEventbrite(): Promise<EventRow[]> {
  const token = Deno.env.get('EVENTBRITE_TOKEN');
  const orgId = Deno.env.get('EVENTBRITE_ORG_ID');
  if (!token || !orgId) return [];
  return fetchEventbriteOrg(token, orgId);
}

async function fetchEventbriteOrg(token: string, orgId: string): Promise<EventRow[]> {
  const url =
    `https://www.eventbriteapi.com/v3/organizations/${orgId}/events/` +
    `?status=live&expand=venue,ticket_availability,organizer`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Eventbrite ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return ((data?.events ?? []) as any[])
    .filter((e) => e?.id && e?.start?.utc)
    .map((e): EventRow => ({
      source: 'eventbrite',
      source_id: String(e.id),
      title: e?.name?.text ?? 'Untitled event',
      host: e?.organizer?.name ?? '',
      cover_url: e?.logo?.url ?? null,
      starts_at: e.start.utc,
      venue: e?.venue?.name ?? (e?.online_event ? 'Virtual' : null),
      city: e?.venue?.address?.city ?? null,
      format: e?.online_event ? 'Virtual' : 'In person',
      price: e?.ticket_availability?.is_free === true ? 'Free' : 'See tickets',
      tags: ['Eventbrite'],
      url: e?.url ?? null,
      ...(plainText(e?.description?.text ?? e?.description?.html) ? { description: plainText(e?.description?.text ?? e?.description?.html)! } : {}),
    }));
}

async function fetchLumaOfficial(): Promise<EventRow[]> {
  const key = Deno.env.get('LUMA_API_KEY');
  if (!key) return [];
  const res = await fetch('https://public-api.lu.ma/public/v1/calendar/list-events', {
    headers: { 'x-luma-api-key': key },
  });
  if (!res.ok) throw new Error(`Luma ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const rows = ((data?.entries ?? []) as any[]).map((entry) => lumaToRow(entry)).filter((r): r is EventRow => !!r);
  await attachLumaDescriptions(rows);
  return rows;
}

// ---------------------------------------------------------------------------
// Unofficial Luma discover (public JSON the luma.com UI calls; no key)
// GET https://api.luma.com/discover/get-paginated-events?slug=tech&latitude=&longitude=
// Place slugs (sf) self-scope; category slugs (tech, ai) need coordinates.
// ---------------------------------------------------------------------------
async function fetchLumaDiscoverPage(params: URLSearchParams): Promise<any[]> {
  const url = `https://api.luma.com/discover/get-paginated-events?${params}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`luma-unofficial ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return Array.isArray(data?.entries) ? data.entries : [];
}

async function fetchUnofficialLuma(): Promise<EventRow[]> {
  if ((Deno.env.get('LUMA_UNOFFICIAL') ?? '1') === '0') return [];
  const cities = csvEnv('LUMA_CITIES', 'sf,nyc,austin,london');
  const categories = csvEnv('LUMA_CATEGORIES', 'tech,ai');
  const seen = new Set<string>();
  const out: EventRow[] = [];

  for (const slug of cities) {
    const place = PLACE_COORDS[slug];
    for (const category of categories) {
      const params = new URLSearchParams({
        slug: category,
        pagination_limit: '20',
      });
      if (place) {
        params.set('latitude', String(place.lat));
        params.set('longitude', String(place.lon));
      } else {
        // Unknown slug: treat it as a place slug (no coords required).
        params.set('slug', slug);
      }
      const entries = await fetchLumaDiscoverPage(params);
      for (const entry of entries) {
        const row = lumaToRow(entry);
        if (!row || seen.has(row.source_id)) continue;
        const blob = `${row.title} ${row.host} ${row.tags.join(' ')}`;
        if (DROP_NOISE.test(blob)) continue;
        seen.add(row.source_id);
        if (place && !row.city) row.city = place.city;
        if (category === 'ai' && !row.tags.includes('AI / ML')) {
          row.tags = ['AI / ML', ...row.tags.filter((t) => t !== 'Luma')];
        }
        out.push(row);
      }
    }
  }
  await attachLumaDescriptions(out);
  return out;
}

async function fetchLumaCalendar(calendarApiId: string): Promise<EventRow[]> {
  const params = new URLSearchParams({
    calendar_api_id: calendarApiId,
    period: 'future',
    pagination_limit: '25',
  });
  const res = await fetch(`https://api.luma.com/calendar/get-items?${params}`);
  if (!res.ok) throw new Error(`luma calendar ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const rows = ((data?.entries ?? []) as any[]).map((entry) => lumaToRow(entry)).filter((r): r is EventRow => !!r);
  await attachLumaDescriptions(rows);
  return rows;
}

// ---------------------------------------------------------------------------
// Broad discovery via Real-Time Events Search (RapidAPI) — networking only
// ---------------------------------------------------------------------------
async function fetchDiscovery(): Promise<EventRow[]> {
  const key = Deno.env.get('EVENTS_API_KEY');
  if (!key) return [];
  const host = 'real-time-events-search.p.rapidapi.com';
  const cities = csvEnv('EVENTS_CITIES', 'San Francisco,New York,Austin,London');
  const keywords = Deno.env.get('EVENTS_QUERY') ?? 'networking meetup';
  const out: EventRow[] = [];
  const seen = new Set<string>();

  for (const city of cities) {
    const query = `${keywords} events in ${city}`;
    const url = `https://${host}/search-events?query=${encodeURIComponent(query)}&date=month&is_virtual=false&start=0`;
    const res = await fetch(url, { headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': host } });
    if (!res.ok) throw new Error(`discovery ${res.status}: ${await res.text()}`);
    const data = await res.json();
    for (const e of data?.data ?? []) {
      const id = e?.event_id ?? e?.link;
      const start = e?.start_time_utc ?? e?.start_time;
      if (!id || !start) continue;
      const title = e?.name ?? 'Untitled event';
      const extra = `${e?.venue?.name ?? ''} ${e?.publisher ?? ''} ${e?.description ?? ''}`;
      if (!isNetworking(title, extra)) continue;
      const sid = String(id);
      if (seen.has(sid)) continue;
      seen.add(sid);
      const venue = e?.venue ?? {};
      out.push({
        source: 'discovery',
        source_id: sid,
        title,
        host: venue?.name ?? e?.publisher ?? '',
        cover_url: e?.thumbnail ?? null,
        starts_at: new Date(start).toISOString(),
        venue: venue?.name ?? null,
        city: venue?.city ?? city,
        format: e?.is_virtual ? 'Virtual' : 'In person',
        price: 'See details',
        tags: ['Networking'],
        url: e?.link ?? null,
        ...(plainText(e?.description) ? { description: plainText(e?.description)! } : {}),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// URL import / Luma page resolve (HTML __NEXT_DATA__ or event_api_id)
// ---------------------------------------------------------------------------
const LUMA_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isLumaUrl(raw: string): boolean {
  try {
    return /(^|\.)(lu\.ma|luma\.com|luma\.link)$/i.test(new URL(raw.trim()).hostname);
  } catch {
    return false;
  }
}

function parseLumaSlug(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (!/(^|\.)(lu\.ma|luma\.com)$/i.test(u.hostname)) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (!parts.length) return null;
    if (['discover', 'home', 'signin', 'create', 'pricing'].includes(parts[0].toLowerCase())) return null;
    if (parts[0] === 'event' || parts[0] === 'e') return parts[1] ?? null;
    return parts[0];
  } catch {
    return null;
  }
}

function parseEventbriteId(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (!/eventbrite\./i.test(u.hostname)) return null;
    return (
      raw.match(/tickets-(\d{8,})/i)?.[1] ??
      u.pathname.match(/\/e\/(\d{8,})/)?.[1] ??
      u.pathname.match(/\/events\/(\d{8,})/)?.[1] ??
      null
    );
  } catch {
    return null;
  }
}

function parseNextData(html: string): any | null {
  const marker = '<script id="__NEXT_DATA__" type="application/json">';
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const jsonStart = start + marker.length;
  const jsonEnd = html.indexOf('</script>', jsonStart);
  if (jsonEnd < 0) return null;
  try {
    return JSON.parse(html.slice(jsonStart, jsonEnd));
  } catch {
    return null;
  }
}

async function fetchLumaPage(urlOrSlug: string): Promise<any> {
  const target = /^https?:\/\//i.test(urlOrSlug.trim())
    ? urlOrSlug.trim()
    : `https://luma.com/${encodeURIComponent(urlOrSlug)}`;
  const res = await fetch(target, {
    headers: { 'User-Agent': LUMA_UA },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`Could not open that Luma page (${res.status}).`);
  const html = await res.text();
  const next = parseNextData(html);
  const initial = next?.props?.pageProps?.initialData;
  if (!initial?.kind || !initial?.data) throw new Error('That Luma link did not look like an event or calendar.');
  return initial;
}

async function fetchLumaEventById(apiId: string): Promise<EventRow> {
  const res = await fetch(`https://api.luma.com/event/get?event_api_id=${encodeURIComponent(apiId)}`);
  if (!res.ok) throw new Error(`Luma event ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const row = lumaToRow(data);
  if (!row) throw new Error('Luma returned an event we could not read.');
  return row;
}

function eventFromJsonLd(raw: string, source: EventRow['source'], sourceId: string, fallbackUrl: string): EventRow | null {
  const blocks = [...raw.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const m of blocks) {
    try {
      const parsed = JSON.parse(m[1]);
      const nodes = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
      const ev = nodes.find((n: any) => String(n?.['@type'] ?? '').toLowerCase().includes('event'));
      if (!ev?.name || !ev?.startDate) continue;
      const loc = ev.location;
      const locName = typeof loc === 'string' ? loc : loc?.name ?? loc?.address?.addressLocality ?? null;
      const city =
        (typeof loc === 'object' && (loc?.address?.addressLocality || loc?.address?.addressRegion)) || null;
      const image = Array.isArray(ev.image) ? ev.image[0] : ev.image;
      return {
        source,
        source_id: sourceId,
        title: ev.name,
        host: ev.organizer?.name ?? ev.performer?.name ?? '',
        cover_url: typeof image === 'string' ? image : image?.url ?? null,
        starts_at: new Date(ev.startDate).toISOString(),
        venue: locName,
        city: typeof city === 'string' ? city : null,
        format: /online|virtual/i.test(JSON.stringify(loc ?? ev.eventAttendanceMode ?? '')) ? 'Virtual' : 'In person',
        price: ev.isAccessibleForFree ? 'Free' : 'See details',
        tags: [],
        url: ev.url ?? fallbackUrl,
        ...(plainText(ev.description) ? { description: plainText(ev.description)! } : {}),
      };
    } catch {
      // try the next block
    }
  }
  return null;
}

async function importEventbrite(url: string): Promise<EventRow[]> {
  const id = parseEventbriteId(url);
  if (!id) throw new Error('That does not look like an Eventbrite event link.');
  const token = Deno.env.get('EVENTBRITE_TOKEN');
  if (token) {
    const res = await fetch(
      `https://www.eventbriteapi.com/v3/events/${id}/?expand=venue,ticket_availability,organizer`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.ok) {
      const e = await res.json();
      return [
        {
          source: 'eventbrite',
          source_id: String(e.id ?? id),
          title: e?.name?.text ?? 'Untitled event',
          host: e?.organizer?.name ?? '',
          cover_url: e?.logo?.url ?? null,
          starts_at: e?.start?.utc ?? new Date().toISOString(),
          venue: e?.venue?.name ?? (e?.online_event ? 'Virtual' : null),
          city: e?.venue?.address?.city ?? null,
          format: e?.online_event ? 'Virtual' : 'In person',
          price: e?.ticket_availability?.is_free === true ? 'Free' : 'See tickets',
          tags: ['Eventbrite'],
          url: e?.url ?? url,
          ...(plainText(e?.description?.text ?? e?.description?.html)
            ? { description: plainText(e?.description?.text ?? e?.description?.html)! }
            : {}),
        },
      ];
    }
  }
  const page = await fetch(url, { headers: { 'User-Agent': 'Gather/1.0 (event-import)' } });
  if (!page.ok) throw new Error(`Could not open that Eventbrite page (${page.status}).`);
  const row = eventFromJsonLd(await page.text(), 'eventbrite', id, url);
  if (!row) throw new Error('Could not read that Eventbrite event. Try a public event page.');
  return [row];
}

type LumaResolve =
  | { kind: 'event'; event: EventRow; calendar_api_id?: string; label?: string }
  | { kind: 'calendar'; calendar_api_id: string; label: string; slug: string };

function calendarFrom(data: any): { calendar_api_id?: string; label?: string; slug?: string } {
  const cal = data?.calendar ?? data;
  const calendar_api_id = typeof cal?.api_id === 'string' && cal.api_id.startsWith('cal-') ? cal.api_id : undefined;
  return {
    calendar_api_id,
    label: typeof cal?.name === 'string' ? cal.name : undefined,
    slug: typeof cal?.slug === 'string' ? cal.slug : undefined,
  };
}

async function resolveLuma(url: string): Promise<LumaResolve> {
  if (!isLumaUrl(url)) throw new Error('That does not look like a Luma link.');
  const slug = parseLumaSlug(url);
  if (slug?.startsWith('evt-')) {
    return { kind: 'event', event: await fetchLumaEventById(slug) };
  }
  // Follow luma.link short URLs (and any other Luma URL) to the public page.
  const initial = await fetchLumaPage(url);
  if (initial.kind === 'event') {
    const apiId = initial.data?.api_id ?? initial.data?.event?.api_id;
    const cal = calendarFrom(initial.data);
    const event =
      typeof apiId === 'string' && apiId.startsWith('evt-')
        ? await fetchLumaEventById(apiId)
        : lumaToRow(initial.data);
    if (!event) throw new Error('Could not read that Luma event.');
    return { kind: 'event', event, ...cal };
  }
  if (initial.kind === 'calendar') {
    const cal = calendarFrom(initial.data);
    if (!cal.calendar_api_id) throw new Error('Could not read that Luma calendar.');
    return {
      kind: 'calendar',
      calendar_api_id: cal.calendar_api_id,
      label: cal.label ?? slug ?? 'Luma calendar',
      slug: cal.slug ?? slug ?? '',
    };
  }
  throw new Error('That Luma link is not a public event or calendar.');
}

async function importFromUrl(url: string): Promise<EventRow[]> {
  if (isLumaUrl(url)) {
    const resolved = await resolveLuma(url);
    if (resolved.kind === 'event') return [resolved.event];
    return fetchLumaCalendar(resolved.calendar_api_id);
  }
  if (parseEventbriteId(url) || /eventbrite\./i.test(url)) {
    return importEventbrite(url);
  }
  throw new Error('Paste a Luma or Eventbrite event link.');
}

/** Fill description for Luma rows that were stored before we kept the write-up. */
async function backfillDescriptions(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from('events')
    .select('id, source_id')
    .eq('source', 'luma')
    .is('description', null)
    .gte('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: true })
    .limit(80);
  if (error) throw new Error(error.message);
  const saved: string[] = [];
  await mapPool((data ?? []) as { id: string; source_id: string | null }[], 6, async (row) => {
    if (!row.source_id?.startsWith('evt-')) return;
    try {
      const res = await fetch(`https://api.luma.com/event/get?event_api_id=${encodeURIComponent(row.source_id)}`);
      if (!res.ok) return;
      const body = await res.json();
      const description = plainText(body?.description_mirror);
      if (!description) return;
      const { error: updateError } = await supabase.from('events').update({ description }).eq('id', row.id);
      if (!updateError) saved.push(row.id);
    } catch {
      // Leave this row blank and try it on the next run.
    }
  });
  return saved.length;
}

/** Fill the real guest count for upcoming Luma rows that don't have one yet. */
async function backfillCounts(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from('events')
    .select('id, source_id')
    .eq('source', 'luma')
    .is('source_attendee_count', null)
    .gte('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: true })
    .limit(120);
  if (error) throw new Error(error.message);
  const saved: string[] = [];
  await mapPool((data ?? []) as { id: string; source_id: string | null }[], 6, async (row) => {
    if (!row.source_id?.startsWith('evt-')) return;
    try {
      const res = await fetch(`https://api.luma.com/event/get?event_api_id=${encodeURIComponent(row.source_id)}`);
      if (!res.ok) return;
      const body = await res.json();
      const guestCount = lumaGuestCount(body, body?.event);
      if (guestCount == null) return;
      const { error: updateError } = await supabase
        .from('events')
        .update({ source_attendee_count: guestCount })
        .eq('id', row.id);
      if (!updateError) saved.push(row.id);
    } catch {
      // Leave this row blank and try it on the next run.
    }
  });
  return saved.length;
}

async function fetchConnectedCalendars(supabase: SupabaseClient): Promise<{ rows: EventRow[]; errors: string[] }> {
  const errors: string[] = [];
  const { data, error } = await supabase.from('event_calendars').select('source, handle, secret, label');
  if (error) {
    if (/does not exist|schema cache|event_calendars/i.test(error.message)) {
      return { rows: [], errors: ['event_calendars: skipped (run db/events-layered.sql)'] };
    }
    throw new Error(error.message);
  }
  const rows: EventRow[] = [];
  for (const cal of data ?? []) {
    try {
      if (cal.source === 'luma') {
        rows.push(...(await fetchLumaCalendar(cal.handle)));
      } else if (cal.source === 'eventbrite') {
        if (!cal.secret) {
          errors.push(`eventbrite ${cal.label}: skipped (no token)`);
          continue;
        }
        rows.push(...(await fetchEventbriteOrg(cal.secret, cal.handle)));
      }
    } catch (e) {
      errors.push(`${cal.source} ${cal.label}: ${e instanceof Error ? e.message : 'unknown'}`);
    }
  }
  return { rows, errors };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const action = typeof body.action === 'string' ? body.action : 'ingest';

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return json({ error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set' }, 500);
  }
  const supabase = createClient(supabaseUrl, serviceKey);

  try {
    if (action === 'resolve-luma') {
      const url = typeof body.url === 'string' ? body.url : '';
      return json(await resolveLuma(url));
    }

    if (action === 'sync-luma-calendar') {
      const id = typeof body.calendar_api_id === 'string' ? body.calendar_api_id : '';
      if (!id.startsWith('cal-')) return json({ error: 'calendar_api_id is required' }, 400);
      const n = await upsert(supabase, await fetchLumaCalendar(id));
      return json({ ingested: { luma: n } });
    }

    if (action === 'backfill-descriptions') {
      const updated = await backfillDescriptions(supabase);
      return json({ updated });
    }

    if (action === 'backfill-counts') {
      const updated = await backfillCounts(supabase);
      return json({ updated });
    }

    if (action === 'import') {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url) return json({ error: 'url is required' }, 400);
      const rows = await importFromUrl(url);
      await upsert(supabase, rows);
      const ids = rows.map((r) => r.source_id);
      const { data: saved } = await supabase
        .from('events')
        .select('id, source, source_id, title, url')
        .in('source_id', ids);
      return json({ imported: rows.length, events: saved ?? rows });
    }

    const errors: string[] = [];
    const ingested: Record<string, number | null> = {
      luma: null,
      eventbrite: null,
      luma_unofficial: null,
      discovery: null,
      calendars: null,
    };

    try {
      const token = Deno.env.get('EVENTBRITE_TOKEN');
      const orgId = Deno.env.get('EVENTBRITE_ORG_ID');
      if (!token || !orgId) {
        errors.push('eventbrite: skipped (EVENTBRITE_TOKEN / EVENTBRITE_ORG_ID not set)');
      } else {
        ingested.eventbrite = await upsert(supabase, await fetchEventbrite());
      }
    } catch (e) {
      errors.push(`eventbrite: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      if (!Deno.env.get('LUMA_API_KEY')) {
        errors.push('luma: skipped (LUMA_API_KEY not set)');
      } else {
        ingested.luma = await upsert(supabase, await fetchLumaOfficial());
      }
    } catch (e) {
      errors.push(`luma: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      ingested.luma_unofficial = await upsert(supabase, await fetchUnofficialLuma());
    } catch (e) {
      errors.push(`luma-unofficial: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      if (!Deno.env.get('EVENTS_API_KEY')) {
        errors.push('discovery: skipped (EVENTS_API_KEY not set)');
      } else {
        ingested.discovery = await upsert(supabase, await fetchDiscovery());
      }
    } catch (e) {
      errors.push(`discovery: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    try {
      const connected = await fetchConnectedCalendars(supabase);
      errors.push(...connected.errors);
      ingested.calendars = await upsert(supabase, connected.rows);
    } catch (e) {
      errors.push(`calendars: ${e instanceof Error ? e.message : 'unknown'}`);
    }

    return json({ ingested, errors });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'unknown';
    const clientAction = action === 'resolve-luma' || action === 'import' || action === 'sync-luma-calendar';
    return json({ error: message }, clientAction ? 400 : 500);
  }
});
