import type { PostgrestSingleResponse } from '@supabase/supabase-js';

import { PEOPLE, personById } from '@/data/mock';
import type { Person } from '@/data/types';
import { normalizeExperience, normalizeExpertise, normalizeLinkedinUrl } from '@/services/profile/outline';
import { supabase } from '@/services/supabase/client';

export const PROFILE_COLS = 'id,name,headline,company,location,avatar_url,interests,open_to';
export const OUTLINE_COLS = `${PROFILE_COLS},expertise,experience,linkedin_url`;

export type ProfileRow = {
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
export function rowToPerson(r: ProfileRow): Person {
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

export function outlineMissing(message: string): boolean {
  return /expertise|experience|linkedin_url/i.test(message);
}

function missingPassesTable(message: string): boolean {
  return /discover_passes/i.test(message) && /schema cache|does not exist|relation/i.test(message);
}

/**
 * People to potentially connect with: everyone except you, anyone you already
 * have a connection with, and anyone you have skipped. Live from Supabase when
 * signed in, empty when signed out; mock only when there is no backend.
 */
export async function getCandidates(): Promise<Person[]> {
  if (!supabase) return PEOPLE;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return [];

  const me = session.user.id;
  // Only surface profiles that opted to be discoverable. Falls back gracefully
  // if the `discoverable` column hasn't been migrated (db/settings.sql) yet.
  let profilesRes: PostgrestSingleResponse<ProfileRow[]> = await supabase
    .from('profiles')
    .select(OUTLINE_COLS)
    .neq('id', me)
    .eq('discoverable', true);
  if (profilesRes.error && outlineMissing(profilesRes.error.message)) {
    profilesRes = await supabase.from('profiles').select(PROFILE_COLS).neq('id', me).eq('discoverable', true);
  }
  if (profilesRes.error && /discoverable/i.test(profilesRes.error.message)) {
    profilesRes = await supabase.from('profiles').select(PROFILE_COLS).neq('id', me);
  }
  const [connsRes, passesRes] = await Promise.all([
    supabase.from('connections').select('requester_id,addressee_id'),
    supabase.from('discover_passes').select('person_id').eq('owner_id', me),
  ]);
  if (profilesRes.error) throw profilesRes.error;
  if (connsRes.error) throw connsRes.error;
  if (passesRes.error && !missingPassesTable(passesRes.error.message)) throw passesRes.error;

  const excluded = new Set<string>();
  (connsRes.data ?? []).forEach((c) => {
    excluded.add(c.requester_id === me ? c.addressee_id : c.requester_id);
  });
  if (!passesRes.error) {
    (passesRes.data ?? []).forEach((row) => excluded.add(row.person_id as string));
  }

  return profilesRes.data
    .filter((p) => !excluded.has(p.id))
    .filter((p) => (p.interests?.length ?? 0) > 0) // only surface onboarded profiles
    .map(rowToPerson);
}

/** Remember a Discover skip on the account. A repeat skip is already saved. */
export async function passCandidate(personId: string): Promise<void> {
  if (!supabase) return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('You need to be signed in to skip someone.');
  const { error } = await supabase.from('discover_passes').insert({
    owner_id: session.user.id,
    person_id: personId,
  });
  if (!error || error.code === '23505') return;
  if (missingPassesTable(error.message)) {
    throw new Error('Run db/discover-passes.sql in the Supabase SQL editor, then skip again.');
  }
  throw error;
}

/** A single person's profile by id. Mock only when there is no backend. */
export async function getPersonById(id: string): Promise<Person | null> {
  if (!supabase) return personById(id) ?? null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  let { data, error } = await supabase.from('profiles').select(OUTLINE_COLS).eq('id', id).maybeSingle();
  if (error && outlineMissing(error.message)) {
    ({ data, error } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle());
  }
  if (error || !data) return null;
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
