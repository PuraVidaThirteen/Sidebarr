/** The signals a matcher scores over. Both User and Person adapt to this. */
export type MatchProfile = {
  interests: string[];
  openTo?: string[];
  location?: string | null;
  /** Mutual connections with the viewer — the graph signal. */
  mutualConnections?: number;
};

export type MatchResult = {
  /** 0–100 fit score. */
  score: number;
  /** Human-readable "why you match". */
  reason: string;
};

/**
 * Scores how well a candidate fits a viewer.
 *
 * The app ships a `HeuristicScorer` (interest overlap + graph + location) so
 * matching is real today with zero infra. The production path swaps in an
 * `EmbeddingScorer` — pgvector nearest-neighbour on profile embeddings (see
 * db/schema.sql `match_candidates`) — optionally re-ranked by an LLM agent that
 * writes the reason. Both satisfy this interface, so screens don't change.
 */
export interface MatchScorer {
  score(viewer: MatchProfile, candidate: MatchProfile): MatchResult;
}
