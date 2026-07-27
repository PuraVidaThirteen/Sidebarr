import type { Person, User } from '@/data/types';
import { supabase } from '@/services/supabase/client';

type AgentMatch = { id: string; score: number; reason: string };

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Rank candidates for a viewer using the AI matching agent (the `match-agent`
 * Edge Function, backed by OpenAI). Returns each Person with an AI-computed
 * score and reason, best first. Throws if the backend/function isn't available —
 * call sites fall back to the heuristic scorer.
 */
export async function rankWithAgent(viewer: User, candidates: Person[]): Promise<Person[]> {
  if (!supabase || candidates.length === 0) throw new Error('agent unavailable');

  const { data, error } = await supabase.functions.invoke('match-agent', {
    body: {
      viewer: {
        name: viewer.name,
        headline: viewer.headline,
        interests: viewer.interests,
        location: viewer.location,
        company: viewer.company,
      },
      candidates: candidates.map((p) => ({
        id: p.id,
        name: p.name,
        headline: p.headline,
        interests: p.interests,
        openTo: p.openTo,
        location: p.location,
        mutualConnections: p.mutualConnections,
      })),
    },
  });

  if (error) throw error;
  const matches = (data?.matches ?? []) as AgentMatch[];
  if (!matches.length) throw new Error('agent returned no matches');

  const byId = new Map(matches.map((m) => [m.id, m]));
  return candidates
    .map((p) => {
      const m = byId.get(p.id);
      return m ? { ...p, matchScore: clamp(m.score), matchReason: m.reason || p.matchReason } : p;
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}
