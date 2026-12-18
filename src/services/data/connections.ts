import { CONNECTIONS } from '@/data/mock';
import type { Connection, ConnectionStatus, Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';
import { currentEdges } from '@/utils/connection-status';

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

  const edges = currentEdges(me, (conns ?? []) as ConnectionRow[]);
  const otherIds = [...edges.keys()];

  const people: Record<string, Person> = {};
  if (otherIds.length) {
    const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLS).in('id', otherIds);
    (profiles as ProfileRow[] | null)?.forEach((p) => {
      people[p.id] = rowToPerson(p);
    });
  }

  return [...edges]
    .map(([otherId, { edge, status }]): Connection | null => {
      const person = people[otherId];
      if (!person) return null;
      return { id: edge.id, person, status, context: edge.context ?? '', lastActivity: '' };
    })
    .filter((c): c is Connection => c !== null);
}

/** Where you stand with one person, or null when there is no open request or connection. */
export async function getConnectionWith(personId: string): Promise<{ id: string; status: ConnectionStatus } | null> {
  if (!supabase) {
    const demo = CONNECTIONS.find((c) => c.person.id === personId);
    return demo ? { id: demo.id, status: demo.status } : null;
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again to see your network.');

  const { data, error } = await supabase
    .from('connections')
    .select('id,requester_id,addressee_id,status,context')
    .or(`requester_id.eq.${personId},addressee_id.eq.${personId}`);
  if (error) throw error;

  const current = currentEdges(session.user.id, (data ?? []) as ConnectionRow[]).get(personId);
  return current ? { id: current.edge.id, status: current.status } : null;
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

/**
 * - `connected`: you are connected now (or already were)
 * - `requested`: your request is waiting on them
 * - `needs-their-scan`: an earlier request of yours is closed, so it is their move
 */
export type QuickConnectResult = 'connected' | 'requested' | 'needs-their-scan';

/**
 * Connect after scanning someone's code. If they already asked you, scanning
 * accepts it, so two people who scan each other end up connected on the spot.
 * Otherwise it sends a normal request. Throws when nothing was saved.
 */
export async function quickConnect(personId: string): Promise<QuickConnectResult> {
  if (!supabase) return 'requested';
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again to connect.');

  const me = session.user.id;
  // RLS limits this to my own rows, so matching the other side is enough.
  const { data, error } = await supabase
    .from('connections')
    .select('id,requester_id,addressee_id,status,context')
    .or(`requester_id.eq.${personId},addressee_id.eq.${personId}`);
  if (error) throw error;

  const edges = ((data ?? []) as ConnectionRow[]).filter((c) => c.requester_id === me || c.addressee_id === me);
  if (edges.some((c) => c.status === 'accepted')) return 'connected';

  const theirs = edges.find((c) => c.requester_id === personId);
  if (theirs) {
    await setConnectionStatus(theirs.id, 'accepted');
    return 'connected';
  }

  const mine = edges.find((c) => c.addressee_id === personId);
  if (mine) return mine.status === 'pending' ? 'requested' : 'needs-their-scan';

  const { error: insertError } = await supabase.from('connections').insert({
    requester_id: me,
    addressee_id: personId,
    status: 'pending',
    context: 'Scanned your code',
  });
  // 23505: the same request was already saved by an earlier tap.
  if (insertError && insertError.code !== '23505') throw insertError;
  return 'requested';
}
