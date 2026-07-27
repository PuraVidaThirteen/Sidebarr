import type { MatchProfile, MatchResult, MatchScorer } from './types';

// Weights sum to 100. Interest overlap dominates; the graph (mutuals),
// co-location, and openness round it out. When we move to embeddings, semantic
// similarity replaces the interest term and these become re-ranking signals.
const WEIGHTS = { interests: 60, mutuals: 22, location: 10, openness: 8 } as const;
const MAX_INTEREST_OVERLAP = 3;
const MUTUALS_SATURATE_AT = 12;

function shared(a: string[], b: string[]): string[] {
  const set = new Set(a.map((x) => x.toLowerCase()));
  return b.filter((x) => set.has(x.toLowerCase()));
}

function reasonFor(overlap: string[], mutuals: number, sameCity: boolean, openTo?: string[]): string {
  if (overlap.length >= 2) return `Both into ${overlap[0]} & ${overlap[1]}`;
  if (overlap.length === 1) return `You both care about ${overlap[0]}`;
  if (mutuals >= 5) return `${mutuals} mutual connections in common`;
  if (sameCity) return `Also networking nearby`;
  if (openTo?.length) return `Open to ${openTo[0].toLowerCase()}`;
  return 'Worth a hello';
}

/** Transparent, infra-free matcher. Deterministic and explainable. */
export class HeuristicScorer implements MatchScorer {
  score(viewer: MatchProfile, candidate: MatchProfile): MatchResult {
    const overlap = shared(viewer.interests, candidate.interests);
    const mutuals = candidate.mutualConnections ?? 0;
    const sameCity =
      !!viewer.location &&
      !!candidate.location &&
      viewer.location.split(',')[0].trim().toLowerCase() ===
        candidate.location.split(',')[0].trim().toLowerCase();

    const interestScore = (Math.min(overlap.length, MAX_INTEREST_OVERLAP) / MAX_INTEREST_OVERLAP) * WEIGHTS.interests;
    const mutualScore = Math.min(mutuals / MUTUALS_SATURATE_AT, 1) * WEIGHTS.mutuals;
    const locationScore = sameCity ? WEIGHTS.location : 0;
    const opennessScore = candidate.openTo?.length ? WEIGHTS.openness : 0;

    // Small floor so nobody reads as a flat 0, capped below 100 to leave room
    // for the "perfect match" feeling.
    const raw = 6 + interestScore + mutualScore + locationScore + opennessScore;
    const score = Math.max(0, Math.min(98, Math.round(raw)));

    return { score, reason: reasonFor(overlap, mutuals, sameCity, candidate.openTo) };
  }
}

export const heuristicScorer = new HeuristicScorer();
