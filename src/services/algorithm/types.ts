/**
 * "Define your algorithm" — the declarative feed-ranking model.
 *
 * An algorithm is *not* code. It's a small, serializable recipe of (a) hard
 * FILTERS that decide which posts are eligible and (b) weighted SIGNALS that
 * score the eligible posts. The engine computes `score = Σ weightᵢ · signalᵢ`
 * and sorts. This keeps running an algorithm essentially free (a weighted sum
 * over data the client already has, no server compute, no sandboxed user code)
 * and portable: the same spec can later compile to a SQL `order by` / pgvector
 * query when feeds get large enough to rank server-side.
 *
 * It mirrors the existing `MatchScorer` philosophy (heuristic.ts) — a
 * transparent weighted blend of signals — just made user-tunable.
 */

/** The signals an algorithm can weight. Each resolves to 0–1 for a post. */
export type SignalKey =
  /** Newer posts score higher (this alone == FIFO / "Latest"). */
  | 'recency'
  /** Upvote count, saturating. */
  | 'popularity'
  /** Comment count, saturating — rewards conversation. */
  | 'discussion'
  /** Shared-interest overlap between you and the post's author (graph). */
  | 'affinity'
  /** Mutual connections you share with the author (graph). */
  | 'closeness'
  /** Per-load random score — the ranking isn't the same every time. */
  | 'chance';

export type SignalDef = {
  key: SignalKey;
  label: string;
  /** One-line explanation shown in the builder. */
  hint: string;
  /** Emoji shown next to the signal in the builder. */
  emoji: string;
};

/** Registry metadata for every tunable signal (drives the builder UI). */
export const SIGNALS: SignalDef[] = [
  { key: 'recency', label: 'Recency', emoji: '⚡️', hint: 'Newer posts rank higher' },
  { key: 'popularity', label: 'Popularity', emoji: '🔥', hint: 'More reactions (like, fire, …) rank higher' },
  { key: 'discussion', label: 'Discussion', emoji: '💬', hint: 'More comments rank higher' },
  { key: 'affinity', label: 'Shared interests', emoji: '✨', hint: 'Authors who share your interests' },
  { key: 'closeness', label: 'Closeness', emoji: '🤝', hint: 'Authors with more mutual connections' },
  { key: 'chance', label: 'Chance', emoji: '🎲', hint: 'Shuffles the ranking so it is not the same every time' },
];

/** Hard filters applied before scoring. All are optional / additive. */
export type FeedFilters = {
  /** Only posts authored by people you're connected to. */
  onlyMyNetwork?: boolean;
  /** Hide posts whose title/body contains any of these (case-insensitive). */
  mutedKeywords?: string[];
  /** If set, only posts whose author shares at least one of these interests. */
  interests?: string[];
};

/** A user-defined (or built-in) ranking recipe. */
export type FeedAlgorithm = {
  id: string;
  name: string;
  /** Optional one-liner the user writes to remember what it's for. */
  description?: string;
  /** SF Symbols / Ionicons glyph name for the selector chip. */
  icon?: string;
  /** Built-ins (e.g. the default "Latest") can't be edited or deleted. */
  builtIn?: boolean;
  filters: FeedFilters;
  /** Signal → weight (0–100). Missing/0 means the signal is ignored. */
  weights: Partial<Record<SignalKey, number>>;
};

/** Everything the engine needs about the viewer + their graph to score posts. */
export type RankContext = {
  viewerId: string | null;
  /** Author id → shared-interest count with the viewer. */
  sharedInterests: Map<string, number>;
  /** Author id → mutual-connection count with the viewer. */
  mutuals: Map<string, number>;
  /** Author ids the viewer is connected to. */
  connectedAuthorIds: Set<string>;
  /** Author id → the interest tags on that author's profile. */
  authorInterests: Map<string, string[]>;
  /** Wall-clock used for recency; injected so ranking stays deterministic. */
  now: number;
  /** Per-load salt for the chance signal. Same salt → same shuffle; a new salt reshuffles. */
  entropy: number;
};
