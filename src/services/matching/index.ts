import type { Person, User } from '@/data/types';

import { heuristicScorer } from './heuristic';
import { relevanceScore } from './relevance';
import type { MatchProfile, MatchResult } from './types';

export type { MatchProfile, MatchResult, MatchScorer } from './types';
export { HeuristicScorer, heuristicScorer } from './heuristic';
export { rankWithAgent } from './agent';
export { assembleGathering, parseGatheringAsk, previewEvent } from './gathering';
export { parseGatheringAskSmart } from './gathering-agent';
export type { GatheringDraft, GatheringIntent } from '@/data/types';

/** The active scorer. Swap to an EmbeddingScorer when the backend is live. */
export const scorer = heuristicScorer;

const viewerProfile = (u: User): MatchProfile => ({
  interests: u.interests,
  location: u.location,
});

const candidateProfile = (p: Person): MatchProfile => ({
  interests: p.interests,
  openTo: p.openTo,
  location: p.location,
  mutualConnections: p.mutualConnections,
});

/**
 * Score one candidate for a viewer. The number is the single, explainable
 * "Match" (the 5-axis relevance model, same one the radar breaks down); the
 * reason sentence comes from the heuristic. One score, shown everywhere.
 */
export function scorePerson(viewer: User, candidate: Person): MatchResult {
  const { reason } = scorer.score(viewerProfile(viewer), candidateProfile(candidate));
  return { score: relevanceScore(viewer, candidate).overall, reason };
}

/**
 * Score + rank people for a viewer, returning each Person with its match fields
 * recomputed for *this* viewer (best first).
 */
export function rankPeople(viewer: User, people: Person[]): Person[] {
  return people
    .map((p) => {
      const { score, reason } = scorePerson(viewer, p);
      return { ...p, matchScore: score, matchReason: reason };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}
