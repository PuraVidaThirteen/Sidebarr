/**
 * Signal functions — each maps a post (given the viewer's graph context) to a
 * 0–1 score. Cheap and pure. All but `chance` are deterministic; chance is a
 * stable shuffle for a given entropy salt, and reshuffles when that salt changes.
 */
import type { FeedPost } from '@/data/types';

import type { RankContext, SignalKey } from './types';

/** Recency half-life: a post's recency score halves every ~2 days. */
const RECENCY_HALF_LIFE_HOURS = 48;
const POPULARITY_SATURATES_AT = 12;
const DISCUSSION_SATURATES_AT = 8;
const AFFINITY_SATURATES_AT = 2; // 2+ shared interests == full affinity
const CLOSENESS_SATURATES_AT = 8;

function recency(post: FeedPost, ctx: RankContext): number {
  const ageHours = Math.max(0, (ctx.now - new Date(post.createdAt).getTime()) / 3_600_000);
  return 0.5 ** (ageHours / RECENCY_HALF_LIFE_HOURS);
}

const saturate = (value: number, at: number) => Math.min(Math.max(value, 0) / at, 1);

/** FNV-1a so chance is a real shuffle of posts, not a random flicker per render. */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 0x100000000;
}

export const SIGNAL_FNS: Record<SignalKey, (post: FeedPost, ctx: RankContext) => number> = {
  recency,
  popularity: (post) => saturate(post.upvotes, POPULARITY_SATURATES_AT),
  discussion: (post) => saturate(post.comments, DISCUSSION_SATURATES_AT),
  affinity: (post, ctx) => saturate(ctx.sharedInterests.get(post.author.id) ?? 0, AFFINITY_SATURATES_AT),
  closeness: (post, ctx) => saturate(ctx.mutuals.get(post.author.id) ?? 0, CLOSENESS_SATURATES_AT),
  chance: (post, ctx) => hash01(`${ctx.entropy}:${post.id}`),
};
