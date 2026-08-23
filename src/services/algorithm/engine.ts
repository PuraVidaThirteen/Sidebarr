/**
 * The ranking engine: apply an algorithm's filters, then sort the survivors by
 * its weighted signal blend. Runs client-side over posts already fetched — so
 * switching or tuning an algorithm costs the platform nothing.
 */
import type { FeedPost, Person, User } from '@/data/types';

import { NetworkGraph } from './graph';
import { SIGNAL_FNS } from './signals';
import type { FeedAlgorithm, RankContext, SignalKey } from './types';

/**
 * The always-present default. Pure recency == first-in/first-out for your
 * network. It can't be edited or deleted; users build on top of it.
 */
export const DEFAULT_ALGORITHM: FeedAlgorithm = {
  id: 'default-latest',
  name: 'Latest',
  description: 'Everything in your network, newest first.',
  icon: 'time-outline',
  builtIn: true,
  filters: {},
  weights: { recency: 100 },
};

/** A couple of built-in starting points people can duplicate and tweak. */
export const STARTER_ALGORITHMS: FeedAlgorithm[] = [
  {
    id: 'builtin-popular',
    name: 'Popular',
    description: 'Surfaces the most reacted-to and discussed posts.',
    icon: 'flame-outline',
    builtIn: true,
    filters: {},
    weights: { popularity: 60, discussion: 25, recency: 15 },
  },
  {
    id: 'builtin-close',
    name: 'Close ties',
    description: 'Prioritizes people you share interests and connections with.',
    icon: 'people-outline',
    builtIn: true,
    filters: {},
    weights: { affinity: 45, closeness: 35, recency: 20 },
  },
  {
    id: 'builtin-shuffle',
    name: 'Shuffle',
    description: 'A bit of chance mixed with what is new, so the feed is not identical every time.',
    icon: 'dice-outline',
    builtIn: true,
    filters: {},
    weights: { chance: 70, recency: 30 },
  },
];

const lc = (s: string) => s.trim().toLowerCase();

/**
 * Build the graph-backed context the signals read from. Done once per feed load
 * and reused across every post, so the graph is walked a single time.
 */
export function buildRankContext(
  viewer: User | null,
  network: Person[],
  connectedIds: Set<string>,
  now = Date.now(),
  entropy = now,
): RankContext {
  const sharedInterests = new Map<string, number>();
  const mutuals = new Map<string, number>();
  const authorInterests = new Map<string, string[]>();

  const viewerId = viewer?.id ?? 'viewer';
  const viewerInterests = new Set((viewer?.interests ?? []).map(lc));

  const graph = NetworkGraph.build(
    { id: viewerId, interests: viewer?.interests ?? [], company: viewer?.company ?? null, location: viewer?.location ?? null },
    network.map((p) => ({
      id: p.id,
      interests: p.interests,
      company: p.company,
      location: p.location,
      mutualConnections: p.mutualConnections,
      connected: connectedIds.has(p.id),
    })),
  );

  network.forEach((p) => {
    authorInterests.set(p.id, p.interests);
    sharedInterests.set(p.id, p.interests.reduce((n, t) => (viewerInterests.has(lc(t)) ? n + 1 : n), 0));
    // Prefer the backend's mutual count; fall back to the graph's common-neighbour
    // count so closeness still means something before that signal is wired up.
    const viaGraph = graph.commonNeighbors(viewerId, p.id);
    mutuals.set(p.id, Math.max(p.mutualConnections ?? 0, viaGraph));
  });

  return { viewerId: viewer?.id ?? null, sharedInterests, mutuals, connectedAuthorIds: connectedIds, authorInterests, now, entropy };
}

function passesFilters(post: FeedPost, algo: FeedAlgorithm, ctx: RankContext): boolean {
  // Your own posts always stay visible (Latest, Close ties, custom filters, …).
  if (post.mine) return true;

  const { filters } = algo;
  if (filters.onlyMyNetwork && !ctx.connectedAuthorIds.has(post.author.id)) return false;

  if (filters.mutedKeywords?.length) {
    const hay = `${post.title} ${post.body}`.toLowerCase();
    if (filters.mutedKeywords.some((k) => k.trim() && hay.includes(lc(k)))) return false;
  }

  if (filters.interests?.length) {
    const want = new Set(filters.interests.map(lc));
    const has = (ctx.authorInterests.get(post.author.id) ?? []).some((t) => want.has(lc(t)));
    if (!has && !post.mine) return false;
  }
  return true;
}

/** Weighted blend, normalized to 0–1 so scores are comparable/displayable. */
export function scorePost(post: FeedPost, algo: FeedAlgorithm, ctx: RankContext): number {
  const entries = Object.entries(algo.weights) as [SignalKey, number][];
  const active = entries.filter(([, w]) => w > 0);
  const total = active.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return SIGNAL_FNS.recency(post, ctx); // empty recipe → recency
  return active.reduce((s, [key, w]) => s + (w / total) * SIGNAL_FNS[key](post, ctx), 0);
}

/**
 * Filter + rank a feed. Stable FIFO tiebreak (newest first) guarantees the
 * default "Latest" algorithm reproduces exact first-in/first-out ordering.
 */
export function rankFeed(posts: FeedPost[], algo: FeedAlgorithm, ctx: RankContext): FeedPost[] {
  const scored = posts
    .filter((p) => passesFilters(p, algo, ctx))
    .map((post) => ({ post, score: scorePost(post, algo, ctx) }));

  scored.sort((a, b) => b.score - a.score || b.post.createdAt.localeCompare(a.post.createdAt));
  return scored.map((s) => s.post);
}
