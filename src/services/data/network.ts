import { PEOPLE } from '@/data/mock';
import type { Person } from '@/data/types';
import { supabase } from '@/services/supabase/client';

import { getConnections } from './connections';
import { getCandidates } from './people';

/**
 * The people that make up the viewer's network for the relevance map: everyone
 * they're connected to, plus discoverable candidates, de-duplicated. Live from
 * Supabase when signed in; the mock roster otherwise (same fallback pattern as
 * every other data service).
 */
export async function getNetworkPeople(): Promise<Person[]> {
  if (!supabase) return PEOPLE;

  const [candidates, connections] = await Promise.all([
    getCandidates().catch(() => [] as Person[]),
    getConnections().catch(() => []),
  ]);

  const byId = new Map<string, Person>();
  connections.forEach((c) => byId.set(c.person.id, c.person));
  candidates.forEach((p) => {
    if (!byId.has(p.id)) byId.set(p.id, p);
  });

  const people = [...byId.values()];
  return people.length > 0 ? people : PEOPLE;
}
