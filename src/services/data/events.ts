import { EVENTS, eventById } from '@/data/mock';
import type { EventFormat, EventSource, NetworkEvent } from '@/data/types';
import { supabase } from '@/services/supabase/client';

const EVENT_SELECT =
  'id, source, title, host, cover_url, starts_at, venue, city, format, price, tags, url, event_attendees(profiles(avatar_url))';

type EventRow = {
  id: string;
  source: EventSource;
  title: string;
  host: string | null;
  cover_url: string | null;
  starts_at: string;
  venue: string | null;
  city: string | null;
  format: EventFormat;
  price: string | null;
  tags: string[] | null;
  url: string | null;
  event_attendees: { profiles: { avatar_url: string | null } | null }[] | null;
};

function rowToEvent(row: EventRow): NetworkEvent {
  const attendees = row.event_attendees ?? [];
  const avatars = attendees.map((a) => a.profiles?.avatar_url).filter((u): u is string => !!u);
  return {
    id: row.id,
    title: row.title,
    host: row.host ?? '',
    source: row.source,
    cover: row.cover_url ?? '',
    startsAt: row.starts_at,
    venue: row.venue ?? '',
    city: row.city ?? '',
    format: row.format,
    price: row.price ?? '',
    attendeeCount: attendees.length,
    attendeeAvatars: avatars.slice(0, 4),
    tags: row.tags ?? [],
    url: row.url ?? undefined,
    goingFriends: 0, // derived from the viewer's graph — wired with real auth
  };
}

/** Upcoming events. Reads Supabase when configured; mock data otherwise. */
export async function getEvents(): Promise<NetworkEvent[]> {
  if (!supabase) return EVENTS;

  const { data, error } = await supabase.from('events').select(EVENT_SELECT).order('starts_at', { ascending: true });

  if (error) throw error;
  return (data as unknown as EventRow[]).map(rowToEvent);
}

/** A single event by id. Reads Supabase when configured; mock fallback. */
export async function getEventById(id: string): Promise<NetworkEvent | null> {
  if (!supabase) return eventById(id) ?? null;

  const { data, error } = await supabase.from('events').select(EVENT_SELECT).eq('id', id).maybeSingle();
  if (error || !data) return eventById(id) ?? null;
  return rowToEvent(data as unknown as EventRow);
}
