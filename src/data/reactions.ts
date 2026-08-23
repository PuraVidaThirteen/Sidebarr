import type { ComponentType } from 'react';

import { ElmoFire } from '@/components/elmo-fire';

/** Emoji reactions people can leave on a feed post. */
export const REACTION_KEYS = ['like', 'love', 'fire', 'insight', 'celebrate', 'connect'] as const;
export type ReactionKey = (typeof REACTION_KEYS)[number];

export type ReactionDef = {
  key: ReactionKey;
  /** Unicode fallback (and the value stored in the DB). */
  emoji: string;
  label: string;
  /** Optional custom sticker rendered instead of the unicode glyph. */
  Sticker?: ComponentType<{ size?: number }>;
};

export const REACTIONS: ReactionDef[] = [
  { key: 'like', emoji: '👍', label: 'Like' },
  { key: 'love', emoji: '❤️', label: 'Love' },
  { key: 'fire', emoji: '🔥', label: 'Elmo fire', Sticker: ElmoFire },
  { key: 'insight', emoji: '💡', label: 'Insight' },
  { key: 'celebrate', emoji: '🎉', label: 'Celebrate' },
  { key: 'connect', emoji: '🤝', label: 'Connect' },
];

export const EMPTY_REACTIONS: Record<ReactionKey, number> = {
  like: 0,
  love: 0,
  fire: 0,
  insight: 0,
  celebrate: 0,
  connect: 0,
};

export function isReactionKey(value: string): value is ReactionKey {
  return (REACTION_KEYS as readonly string[]).includes(value);
}

export function reactionTotal(counts: Record<ReactionKey, number>): number {
  return REACTION_KEYS.reduce((n, k) => n + (counts[k] ?? 0), 0);
}
