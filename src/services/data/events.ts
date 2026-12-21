import { EVENTS, eventById } from '@/data/mock';
import type { EventCalendar, EventFormat, EventSource, NetworkEvent } from '@/data/types';
import { inferFocusTags } from '@/services/matching/event-focus';
import { supabase } from '@/services/supabase/client';
import { visibleEvents } from '@/utils/format';

const EVENT_SELECT =
  'id, source, title, host, cover_url, starts_at, venue, city, format, price, tags, url, event_attendees(profile_id, profiles(avatar_url))';
const EVENT_SELECT_GEO = EVENT_SELECT.replace('city,', 'city, latitude, longitude,');
const EVENT_SELECT_DESC = EVENT_SELECT_GEO.replace('title,', 'title, description,');
const EVENT_SELECT_FULL = EVENT_SELECT_DESC.replace('price,', 'price, source_attendee_count,');

const SOURCES: EventSource[] = ['luma', 'eventbrite', 'network', 'discovery'];

type EventRow = {
  id: string;
  source: string;
  title: string;
  host: string | null;
  description?: string | null;
  cover_url: string | null;
  starts_at: string;
  venue: string | null;
  city: string | null;
  latitude?: number | null;
  longitude?: number | null;
  format: EventFormat;
  price: string | null;
  tags: string[] | null;
  url: string | null;
  source_attendee_count?: number | null;
  event_attendees: { profile_id: string; profiles: { avatar_url: string | null } | null }[] | null;
};

function asSource(raw: string): EventSource {
  return SOURCES.includes(raw as EventSource) ? (raw as EventSource) : 'discovery';
}

function rowToEvent(row: EventRow, me: string | null): NetworkEvent {
  const attendees = row.event_attendees ?? [];
  const avatars = attendees.map((a) => a.profiles?.avatar_url).filter((u): u is string => !!u);
  const sourceCount =
    typeof row.source_attendee_count === 'number' && row.source_attendee_count > 0
      ? row.source_attendee_count
      : undefined;
  return {
    id: row.id,
    title: row.title,
    host: row.host ?? '',
    description: row.description?.trim() || undefined,
    source: asSource(row.source),
    cover: row.cover_url ?? '',
    startsAt: row.starts_at,
    venue: row.venue ?? '',
    city: row.city ?? '',
    latitude: finiteCoord(row.latitude),
    longitude: finiteCoord(row.longitude),
    format: row.format,
    price: row.price ?? '',
    attendeeCount: Math.max(attendees.length, sourceCount ?? 0),
    sourceAttendeeCount: sourceCount,
    attendeeAvatars: avatars.slice(0, 4),
    tags: row.tags ?? [],
    url: row.url ?? undefined,
    goingFriends: 0,
    attending: !!me && attendees.some((a) => a.profile_id === me),
  };
}

function eventError(error: { message?: string; code?: string; details?: string }): string {
  const msg = `${error.message ?? ''} ${error.details ?? ''}`;
  if (error.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return 'Could not save that event — run db/events-layered.sql in the Supabase SQL editor.';
  }
  if (/does not exist|schema cache/i.test(msg)) {
    return 'Could not save that event — run db/events-layered.sql in the Supabase SQL editor.';
  }
  return error.message || 'Could not save that event. Try again.';
}

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user.id) return session.user.id;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function ensureOwnProfile(me: string, name?: string): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.from('profiles').select('id').eq('id', me).maybeSingle();
  if (data) return;
  const { data: auth } = await supabase.auth.getUser();
  const meta = (auth.user?.user_metadata ?? {}) as Record<string, string | undefined>;
  await supabase.from('profiles').insert({
    id: me,
    name: name?.trim() || meta.full_name?.trim() || meta.name?.trim() || auth.user?.email?.split('@')[0] || 'New member',
  });
}

// ---- Mock store (no backend) ----------------------------------------------
const mockExtra: NetworkEvent[] = [];
const mockCalendars: EventCalendar[] = [];
const mockGoingIds = new Set<string>(EVENTS.filter((e) => e.attending).map((e) => e.id));

function withMockGoing(event: NetworkEvent): NetworkEvent {
  return { ...event, attending: mockGoingIds.has(event.id) };
}

function allMock(): NetworkEvent[] {
  return visibleEvents([...mockExtra, ...EVENTS].map(withMockGoing));
}

function finiteCoord(value: number | null | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function geoMissing(message: string): boolean {
  return /latitude|longitude/i.test(message) && /column|schema cache/i.test(message);
}

function descriptionMissing(message: string): boolean {
  return /description/i.test(message) && /column|schema cache/i.test(message);
}

function countMissing(message: string): boolean {
  return /source_attendee_count/i.test(message) && /column|schema cache/i.test(message);
}

/** Events that have not started yet. */
export async function getEvents(): Promise<NetworkEvent[]> {
  if (!supabase) return allMock();

  const cutoff = new Date().toISOString();
  const run = (columns: string) =>
    supabase!
      .from('events')
      .select(columns)
      .gte('starts_at', cutoff)
      .order('starts_at', { ascending: true });

  let { data, error } = await run(EVENT_SELECT_FULL);
  if (error && countMissing(error.message)) ({ data, error } = await run(EVENT_SELECT_DESC));
  if (error && descriptionMissing(error.message)) ({ data, error } = await run(EVENT_SELECT_GEO));
  if (error && geoMissing(error.message)) ({ data, error } = await run(EVENT_SELECT));
  if (error) throw error;
  const me = await uid();
  return visibleEvents((data as unknown as EventRow[]).map((row) => rowToEvent(row, me)));
}

/** A single event by id. Mock only when there is no backend. */
export async function getEventById(id: string): Promise<NetworkEvent | null> {
  if (!supabase) return allMock().find((e) => e.id === id) ?? eventById(id) ?? null;

  const run = (columns: string) => supabase!.from('events').select(columns).eq('id', id).maybeSingle();
  let { data, error } = await run(EVENT_SELECT_FULL);
  if (error && countMissing(error.message)) ({ data, error } = await run(EVENT_SELECT_DESC));
  if (error && descriptionMissing(error.message)) ({ data, error } = await run(EVENT_SELECT_GEO));
  if (error && geoMissing(error.message)) ({ data, error } = await run(EVENT_SELECT));
  if (error || !data) return null;
  const me = await uid();
  return rowToEvent(data as unknown as EventRow, me);
}

export type CreateEventInput = {
  title: string;
  host: string;
  startsAt: string;
  venue: string;
  city: string;
  format: EventFormat;
  price: string;
  url?: string;
};

/** Native Sidebarr event. Mock-fallback when Supabase is not configured. */
export async function createEvent(input: CreateEventInput, authorName?: string): Promise<NetworkEvent> {
  const tags = [...new Set(['Sidebarr', ...inferFocusTags({ title: input.title, host: input.host, tags: [] })])];
  const event: NetworkEvent = {
    id: `local-${Date.now()}`,
    title: input.title.trim(),
    host: input.host.trim(),
    source: 'network',
    cover: '',
    startsAt: input.startsAt,
    venue: input.venue.trim(),
    city: input.city.trim(),
    format: input.format,
    price: input.price.trim() || 'Free',
    attendeeCount: 1,
    attendeeAvatars: [],
    tags,
    goingFriends: 0,
    attending: true,
    url: input.url?.trim() || undefined,
  };

  if (!supabase) {
    mockGoingIds.add(event.id);
    mockExtra.unshift(event);
    return event;
  }

  const me = await uid();
  if (!me) throw new Error('Sign in to create an event.');
  await ensureOwnProfile(me, authorName);

  const { data, error } = await supabase
    .from('events')
    .insert({
      source: 'network',
      source_id: me.slice(0, 8) + '-' + Date.now().toString(36),
      title: event.title,
      host: event.host,
      starts_at: event.startsAt,
      venue: event.venue || null,
      city: event.city || null,
      format: event.format,
      price: event.price,
      tags,
      url: event.url ?? null,
      created_by: me,
    })
    .select(EVENT_SELECT)
    .single();

  if (error) throw new Error(eventError(error));
  const created = rowToEvent(data as unknown as EventRow, me);
  await supabase.from('event_attendees').insert({ event_id: created.id, profile_id: me, status: 'going' });
  return { ...created, attendeeCount: Math.max(1, created.attendeeCount), attending: true };
}

/** Mark the current viewer as going / not going. */
export async function setGoing(eventId: string, going: boolean): Promise<void> {
  if (!supabase) {
    if (going) mockGoingIds.add(eventId);
    else mockGoingIds.delete(eventId);
    const extra = mockExtra.find((e) => e.id === eventId);
    if (extra) extra.attending = going;
    return;
  }

  const me = await uid();
  if (!me) throw new Error('Sign in to RSVP.');
  if (going) {
    const { error } = await supabase
      .from('event_attendees')
      // Members may add and remove their own row but not update it, so leave an existing one alone.
      .upsert(
        { event_id: eventId, profile_id: me, status: 'going' },
        { onConflict: 'event_id,profile_id', ignoreDuplicates: true },
      );
    if (error) throw new Error(eventError(error));
    return;
  }
  const { error } = await supabase.from('event_attendees').delete().eq('event_id', eventId).eq('profile_id', me);
  if (error) throw new Error(eventError(error));
}

function invokeError(error: { message?: string } | null, fallback: string): string {
  const msg = error?.message ?? '';
  if (/not found|404|FUNCTIONS/i.test(msg)) {
    return 'Event import is not deployed yet. Run `supabase functions deploy ingest-events`.';
  }
  if (/non-2xx/i.test(msg)) {
    return 'Could not read that Luma link. If you just updated ingest-events, redeploy it.';
  }
  return msg || fallback;
}

async function invokeIngest(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('ingest-events', { body });
  const payload = (data && typeof data === 'object' ? data : null) as Record<string, unknown> | null;
  if (payload?.error) throw new Error(String(payload.error));
  if (error) throw new Error(invokeError(error, 'Could not reach ingest-events.'));
  return payload ?? {};
}

/** Paste a public Luma or Eventbrite URL. Upserts via ingest-events. */
export async function importEventFromUrl(url: string): Promise<NetworkEvent[]> {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('Paste a Luma or Eventbrite link.');

  if (!supabase) {
    const host = /luma|lu\.ma/i.test(trimmed) ? 'luma' : /eventbrite/i.test(trimmed) ? 'eventbrite' : null;
    if (!host) throw new Error('Paste a Luma or Eventbrite link.');
    const slug = trimmed.replace(/\/$/, '').split('/').pop() ?? 'imported';
    const event: NetworkEvent = {
      id: `import-${Date.now()}`,
      title: slug.replace(/[-_]+/g, ' '),
      host: '',
      source: host,
      cover: '',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      venue: '',
      city: '',
      format: 'In person',
      price: 'See details',
      attendeeCount: 0,
      attendeeAvatars: [],
      tags: [],
      goingFriends: 0,
      url: trimmed,
    };
    mockExtra.unshift(event);
    return [event];
  }

  const data = await invokeIngest({ action: 'import', url: trimmed });

  const imported = (data?.events ?? []) as { id?: string; title?: string; url?: string }[];
  const ids = imported.map((r) => r.id).filter((id): id is string => !!id);
  if (ids.length) {
    const all = await getEvents();
    const found = all.filter((e) => ids.includes(e.id));
    if (found.length) return found;
    const first = await getEventById(ids[0]);
    if (first) return [first];
  }
  return [];
}

export async function listEventCalendars(): Promise<EventCalendar[]> {
  if (!supabase) return mockCalendars;
  const me = await uid();
  if (!me) return [];
  const { data, error } = await supabase
    .from('event_calendars')
    .select('id, source, label, handle')
    .eq('profile_id', me)
    .order('created_at', { ascending: false });
  if (error) {
    if (/does not exist|schema cache|event_calendars/i.test(error.message)) return [];
    throw new Error(eventError(error));
  }
  return (data ?? []) as EventCalendar[];
}

export async function connectLumaCalendar(url: string): Promise<EventCalendar> {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('Paste a public Luma calendar link.');

  if (!supabase) {
    const cal: EventCalendar = {
      id: `cal-${Date.now()}`,
      source: 'luma',
      label: trimmed.replace(/\/$/, '').split('/').pop() ?? 'Luma calendar',
      handle: trimmed,
    };
    mockCalendars.unshift(cal);
    return cal;
  }

  const me = await uid();
  if (!me) throw new Error('Sign in to connect a calendar.');
  await ensureOwnProfile(me);

  const data = await invokeIngest({ action: 'resolve-luma', url: trimmed });
  const calendarApiId = typeof data.calendar_api_id === 'string' ? data.calendar_api_id : '';
  const label = typeof data.label === 'string' && data.label.trim() ? data.label : 'Luma calendar';
  if (!calendarApiId.startsWith('cal-')) {
    if (data.kind === 'event') {
      throw new Error('That event is not on a public calendar we can follow. Import it from Add event → Paste a link.');
    }
    throw new Error('That Luma link is not a public calendar.');
  }

  const row = {
    profile_id: me,
    source: 'luma' as const,
    label,
    handle: calendarApiId,
  };
  const { data: saved, error: insertError } = await supabase
    .from('event_calendars')
    .upsert(row, { onConflict: 'profile_id,source,handle' })
    .select('id, source, label, handle')
    .single();
  if (insertError) throw new Error(eventError(insertError));

  await invokeIngest({ action: 'sync-luma-calendar', calendar_api_id: row.handle });

  return saved as EventCalendar;
}

export async function connectEventbriteOrg(orgId: string, token: string, label?: string): Promise<EventCalendar> {
  const handle = orgId.trim();
  const secret = token.trim();
  if (!handle || !secret) throw new Error('Eventbrite needs an organization id and a private token.');

  if (!supabase) {
    const cal: EventCalendar = {
      id: `eb-${Date.now()}`,
      source: 'eventbrite',
      label: label?.trim() || `Eventbrite ${handle}`,
      handle,
    };
    mockCalendars.unshift(cal);
    return cal;
  }

  const me = await uid();
  if (!me) throw new Error('Sign in to connect Eventbrite.');
  await ensureOwnProfile(me);

  const { data, error } = await supabase
    .from('event_calendars')
    .upsert(
      {
        profile_id: me,
        source: 'eventbrite',
        label: label?.trim() || `Eventbrite ${handle}`,
        handle,
        secret,
      },
      { onConflict: 'profile_id,source,handle' },
    )
    .select('id, source, label, handle')
    .single();
  if (error) throw new Error(eventError(error));
  return data as EventCalendar;
}

export async function disconnectEventCalendar(id: string): Promise<void> {
  if (!supabase) {
    const i = mockCalendars.findIndex((c) => c.id === id);
    if (i >= 0) mockCalendars.splice(i, 1);
    return;
  }
  const { error } = await supabase.from('event_calendars').delete().eq('id', id);
  if (error) throw new Error(eventError(error));
}
