import { PEOPLE } from '@/data/mock';
import type { Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

import { rowToPerson, type ProfileRow } from './people';

// These call the functions in db/find-people.sql. The matching happens in the
// database, so the app never receives anyone's email or phone number.

/** Members matching a name, a full email address, or a full phone number. */
export async function findPeople(query: string): Promise<Person[]> {
  if (!supabase) {
    const q = query.trim().toLowerCase();
    return PEOPLE.filter((p) => p.name.toLowerCase().includes(q));
  }
  const { data, error } = await supabase.rpc('find_people', { q: query });
  if (error) throw error;
  return ((data ?? []) as ProfileRow[]).map(rowToPerson);
}

/** Who a personal invite is from, or null when it is wrong or expired. */
export async function inviteFrom(code: string): Promise<Person | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('invite_from', { invite: code });
  if (error) throw error;
  const row = ((data ?? []) as ProfileRow[])[0];
  return row ? rowToPerson(row) : null;
}

/** Connect with whoever sent the invite. */
export async function acceptInvite(code: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('accept_invite', { invite: code });
  if (error) throw error;
}

/** Your own invite code. Null when there is no backend. */
export async function getMyInviteCode(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_invite_code');
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Your own phone number, as digits with the country code. */
export async function getMyPhone(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profile_phones').select('phone').maybeSingle();
  if (error) throw error;
  return (data?.phone as string | undefined) ?? null;
}

/** Save your phone number, or remove it with an empty string. */
export async function saveMyPhone(phone: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('set_my_phone', { raw: phone });
  if (error) throw error;
}
