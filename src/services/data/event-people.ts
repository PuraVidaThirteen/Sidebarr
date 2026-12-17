import { CONNECTIONS, PEOPLE } from '@/data/mock';
import type { Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

import { OUTLINE_COLS, PROFILE_COLS, outlineMissing, rowToPerson, type ProfileRow } from './people';

/**
 * Two sets of attendee intelligence for an event:
 *  - `reconnect`: people you're already connected with who are going (warm touch)
 *  - `discover`:  people you haven't met who are going (new, ranked like Discover)
 */
export type EventPeople = { reconnect: Person[]; discover: Person[] };

const MAX_PER_SET = 12;

function missingPassesTable(message: string): boolean {
  return /discover_passes/i.test(message) && /schema cache|does not exist|relation/i.test(message);
}

/** Demo partition for the no-backend build: known vs. new, independent of a real RSVP list. */
function mockEventPeople(): EventPeople {
  const connectedIds = new Set(CONNECTIONS.filter((c) => c.status === 'connected').map((c) => c.person.id));
  const reconnect = CONNECTIONS.filter((c) => c.status === 'connected').map((c) => c.person);
  const discover = PEOPLE.filter((p) => !connectedIds.has(p.id)).slice(0, MAX_PER_SET);
  return { reconnect, discover };
}

type AttendeeRow = { profile_id: string; profiles: ProfileRow | null };

export async function getEventPeople(eventId: string): Promise<EventPeople> {
  if (!supabase) return mockEventPeople();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { reconnect: [], discover: [] };
  const me = session.user.id;

  const selectAttendees = (cols: string) =>
    supabase!
      .from('event_attendees')
      .select(`profile_id, profiles(${cols})`)
      .eq('event_id', eventId)
      .neq('profile_id', me);

  let attendees = await selectAttendees(OUTLINE_COLS);
  if (attendees.error && outlineMissing(attendees.error.message)) attendees = await selectAttendees(PROFILE_COLS);
  if (attendees.error) throw attendees.error;

  const [connsRes, passesRes] = await Promise.all([
    supabase.from('connections').select('requester_id,addressee_id,status'),
    supabase.from('discover_passes').select('person_id').eq('owner_id', me),
  ]);
  if (connsRes.error) throw connsRes.error;
  if (passesRes.error && !missingPassesTable(passesRes.error.message)) throw passesRes.error;

  const acceptedIds = new Set<string>();
  const anyEdgeIds = new Set<string>();
  (connsRes.data ?? []).forEach((c) => {
    const other = c.requester_id === me ? c.addressee_id : c.requester_id;
    anyEdgeIds.add(other);
    if (c.status === 'accepted') acceptedIds.add(other);
  });
  const passedIds = new Set<string>(
    passesRes.error ? [] : (passesRes.data ?? []).map((row) => row.person_id as string),
  );

  const reconnect: Person[] = [];
  const discover: Person[] = [];
  const seen = new Set<string>();
  for (const row of (attendees.data ?? []) as unknown as AttendeeRow[]) {
    const profile = row.profiles;
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);
    const person = rowToPerson(profile);

    if (acceptedIds.has(person.id)) {
      reconnect.push(person);
      continue;
    }
    if (anyEdgeIds.has(person.id)) continue; // a request is already open — not a fresh discover
    if (passedIds.has(person.id)) continue; // skipped stays skipped
    if ((profile.interests?.length ?? 0) === 0) continue; // onboarded profiles only
    discover.push(person);
  }

  return { reconnect: reconnect.slice(0, MAX_PER_SET), discover: discover.slice(0, MAX_PER_SET) };
}
