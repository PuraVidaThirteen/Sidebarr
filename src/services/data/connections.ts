import { CONNECTIONS } from '@/data/mock';
import type { Connection, ConnectionStatus, Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

const PROFILE_COLS = 'id,name,headline,company,location,avatar_url,interests,open_to';

type ProfileRow = {
  id: string;
  name: string | null;
  headline: string | null;
  company: string | null;
  location: string | null;
  avatar_url: string | null;
  interests: string[] | null;
  open_to: string[] | null;
};

type ConnectionRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  context: string | null;
};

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
    mutualConnections: 0,
    openTo: r.open_to ?? [],
  };
}

/**
 * Your connections, split into incoming requests, pending sends, and accepted —
 * derived from your side of each edge. Demo data only when there is no backend;
 * a missing session throws so the screen can offer a retry.
 */
export async function getConnections(): Promise<Connection[]> {
  if (!supabase) return CONNECTIONS;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again to see your network.');

  const me = session.user.id;
  const { data: conns, error } = await supabase
    .from('connections')
    .select('id,requester_id,addressee_id,status,context')
    .neq('status', 'declined'); // RLS already limits to my rows
  if (error) throw error;

  const rows = (conns ?? []) as ConnectionRow[];
  const otherIds = [...new Set(rows.map((c) => (c.requester_id === me ? c.addressee_id : c.requester_id)))];

  const people: Record<string, Person> = {};
  if (otherIds.length) {
    const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLS).in('id', otherIds);
    (profiles as ProfileRow[] | null)?.forEach((p) => {
      people[p.id] = rowToPerson(p);
    });
  }

  return rows
    .map((c): Connection | null => {
      const otherId = c.requester_id === me ? c.addressee_id : c.requester_id;
      const person = people[otherId];
      if (!person) return null;
      let status: ConnectionStatus = 'connected';
      if (c.status === 'pending') status = c.addressee_id === me ? 'incoming' : 'pending';
      return { id: c.id, person, status, context: c.context ?? '', lastActivity: '' };
    })
    .filter((c): c is Connection => c !== null);
}

/** Accept or decline a connection. No-op in mock mode. */
export async function setConnectionStatus(id: string, status: 'accepted' | 'declined'): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('connections')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}
