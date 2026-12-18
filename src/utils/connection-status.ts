import type { ConnectionStatus } from '@/data/types';

export type ConnectionEdge = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
};

const RANK: Record<ConnectionStatus, number> = { connected: 3, incoming: 2, pending: 1 };

/** Where one edge leaves you with the other person, or null if it is closed. */
function statusOf(me: string, edge: ConnectionEdge): ConnectionStatus | null {
  if (edge.status === 'declined') return null;
  if (edge.status === 'accepted') return 'connected';
  return edge.addressee_id === me ? 'incoming' : 'pending';
}

/**
 * Two people can have two edges, one in each direction (both asked). Returns the
 * one that matters per person: connected, then their request, then yours.
 */
export function currentEdges<E extends ConnectionEdge>(
  me: string,
  edges: E[],
): Map<string, { edge: E; status: ConnectionStatus }> {
  const best = new Map<string, { edge: E; status: ConnectionStatus }>();
  for (const edge of edges) {
    if (edge.requester_id !== me && edge.addressee_id !== me) continue;
    const status = statusOf(me, edge);
    if (!status) continue;
    const other = edge.requester_id === me ? edge.addressee_id : edge.requester_id;
    const current = best.get(other);
    if (!current || RANK[status] > RANK[current.status]) best.set(other, { edge, status });
  }
  return best;
}
