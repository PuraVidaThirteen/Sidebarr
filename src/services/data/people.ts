import { PEOPLE, personById } from '@/data/mock';
import type { Person } from '@/data/types';
import { normalizeExperience, normalizeExpertise, normalizeLinkedinUrl } from '@/services/profile/outline';
import { supabase } from '@/services/supabase/client';

const PROFILE_COLS = 'id,name,headline,company,location,avatar_url,interests,open_to';
const OUTLINE_COLS = `${PROFILE_COLS},expertise,experience,linkedin_url`;

type ProfileRow = {
  id: string;
  name: string | null;
  headline: string | null;
  company: string | null;
  location: string | null;
  avatar_url: string | null;
  interests: string[] | null;
  open_to: string[] | null;
  expertise?: string[] | null;
  experience?: unknown;
  linkedin_url?: string | null;
};

// matchScore/matchReason are filled by the matcher (rankPeople) for the viewer;
// mutualConnections is a graph signal we compute later.
function rowToPerson(r: ProfileRow): Person {
  return {
    id: r.id,
    name: r.name ?? 'Member',
    headline: r.headline ?? '',
    company: r.company ?? '',
    location: r.location ?? '',
    avatar: r.avatar_url ?? '',
    matchScore: 0,
    matchReason: '',
    interests: r.interests ?? [],
    expertise: normalizeExpertise(r.expertise),
    experience: normalizeExperience(r.experience),
    linkedinUrl: normalizeLinkedinUrl(r.linkedin_url).url,
    mutualConnections: 0,
    openTo: r.open_to ?? [],
  };
}

function outlineMissing(message: string): boolean {
  return /expertise|experience|linkedin_url/i.test(message);
}

/**
 * People to potentially connect with: everyone except you and anyone you
 * already have a connection with. Live from Supabase when signed in; mock
 * otherwise.
 */
export async function getCandidates(): Promise<Person[]> {
  if (!supabase) return PEOPLE;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return PEOPLE;

  const me = session.user.id;
  // Only surface profiles that opted to be discoverable. Falls back gracefully
  // if the `discoverable` column hasn't been migrated (db/settings.sql) yet.
  let profilesRes = await supabase.from('profiles').select(OUTLINE_COLS).neq('id', me).eq('discoverable', true);
  if (profilesRes.error && outlineMissing(profilesRes.error.message)) {
    profilesRes = await supabase.from('profiles').select(PROFILE_COLS).neq('id', me).eq('discoverable', true);
  }
  if (profilesRes.error && /discoverable/i.test(profilesRes.error.message)) {
    profilesRes = await supabase.from('profiles').select(PROFILE_COLS).neq('id', me);
  }
  const connsRes = await supabase.from('connections').select('requester_id,addressee_id'); // RLS: only mine
  if (profilesRes.error) throw profilesRes.error;

  const excluded = new Set<string>();
  (connsRes.data ?? []).forEach((c) => {
    excluded.add(c.requester_id === me ? c.addressee_id : c.requester_id);
  });

  return (profilesRes.data as ProfileRow[])
    .filter((p) => !excluded.has(p.id))
    .filter((p) => (p.interests?.length ?? 0) > 0) // only surface onboarded profiles
    .map(rowToPerson);
}

/** A single person's profile by id. Live from Supabase; mock fallback. */
export async function getPersonById(id: string): Promise<Person | null> {
  if (!supabase) return personById(id) ?? null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return personById(id) ?? null;

  let { data, error } = await supabase.from('profiles').select(OUTLINE_COLS).eq('id', id).maybeSingle();
  if (error && outlineMissing(error.message)) {
    ({ data, error } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle());
  }
  if (error || !data) return personById(id) ?? null;
  return rowToPerson(data as ProfileRow);
}

/**
 * Send a connection request to someone (persists under RLS). The optional
 * `message` is the intro that goes out with the request; it's stored on the
 * edge's `context`. No-op in mock mode.
 */
export async function sendConnectionRequest(addresseeId: string, message?: string): Promise<void> {
  if (!supabase) return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const { error } = await supabase.from('connections').insert({
    requester_id: session.user.id,
    addressee_id: addresseeId,
    status: 'pending',
    context: message?.trim() || 'Requested from Discover',
  });
  if (error) throw error;
}
