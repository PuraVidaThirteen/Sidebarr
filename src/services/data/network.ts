import { CONNECTIONS, PEOPLE } from '@/data/mock';
import type { ConnectionStatus, Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

import { getConnections } from './connections';
import { getCandidates } from './people';

/** How the viewer is tied to a person on the relevance map. */
export type NetworkTie = 'connected' | 'requested' | 'suggested';

export type NetworkMember = { person: Person; tie: NetworkTie };

// Accepted → connected; a pending/incoming request → requested; everyone else
// (discoverable candidates) → suggested.
function tieForStatus(status: ConnectionStatus): NetworkTie {
  return status === 'connected' ? 'connected' : 'requested';
}

/**
 * The people that make up the viewer's network for the relevance map — their
 * connections (and open requests) plus discoverable suggestions — each tagged
 * with how they're tied to the viewer so the map can tell them apart. Live from
 * Supabase when signed in; the mock roster otherwise.
 */
export async function getNetworkPeople(): Promise<NetworkMember[]> {
  if (!supabase) {
    const ties = new Map<string, NetworkTie>();
    CONNECTIONS.forEach((c) => ties.set(c.person.id, tieForStatus(c.status)));
    return PEOPLE.map((p) => ({ person: p, tie: ties.get(p.id) ?? 'suggested' }));
  }

  const [candidates, connections] = await Promise.all([
    getCandidates().catch(() => [] as Person[]),
    getConnections().catch(() => []),
  ]);

  const byId = new Map<string, NetworkMember>();
  connections.forEach((c) => byId.set(c.person.id, { person: c.person, tie: tieForStatus(c.status) }));
  candidates.forEach((p) => {
    if (!byId.has(p.id)) byId.set(p.id, { person: p, tie: 'suggested' });
  });

  const members = [...byId.values()];
  return members.length > 0 ? members : PEOPLE.map((p) => ({ person: p, tie: 'suggested' as NetworkTie }));
}
