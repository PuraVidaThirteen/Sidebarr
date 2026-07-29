import type { Person, RelevanceAxis, RelevanceScore, User } from '@/data/types';

/**
 * Per-person relevance breakdown for the radar chart on the Networking tab.
 *
 * All five axes are now real signals:
 *  - Shared interests, Mutual connections, Proximity — profile-intrinsic.
 *  - Opportunity fit — how the viewer's "networking for" goals line up with the
 *    person's (direct overlap + complementary pairs like Hiring ↔ New role).
 *  - Recent activity — how recently you've messaged, passed in via `signals`
 *    (message recency); 0 when you haven't talked yet.
 *
 * The headline Match number is the profile-intrinsic axes + opportunity fit
 * (all computable identically on any screen, so Match stays consistent). Recent
 * activity is shown on the radar as relationship warmth but is deliberately kept
 * out of the Match number, since it's contextual (not every screen loads message
 * history).
 */

// FLOOR + weights = 100, capped at 98. Interest overlap dominates; opportunity
// fit is a strong secondary signal.
const FLOOR = 8;
const WEIGHTS = { interests: 56, mutuals: 14, proximity: 10, opportunity: 12 } as const;
const MAX_INTEREST_OVERLAP = 2; // 2+ shared interests counts as a full overlap
const MUTUALS_SATURATE_AT = 12;
const OPPORTUNITY_SATURATE_AT = 2; // 2+ goal matches = full opportunity fit

// Complementary networking goals — one side's need meets the other's.
const COMPLEMENTS: Record<string, string[]> = {
  hiring: ['new role'],
  'new role': ['hiring'],
  investors: ['investing'],
  investing: ['investors'],
  mentorship: ['advisors'],
  advisors: ['mentorship'],
};

/** Extra context that isn't on the profile itself. */
export type RelevanceSignals = {
  /** ISO timestamp of the last message exchanged with this person. */
  lastActivityAt?: string | null;
};

const lc = (s: string) => s.trim().toLowerCase();

function city(location?: string | null): string {
  return (location ?? '').split(',')[0].trim().toLowerCase();
}

function overlapCount(a: string[], b: string[]): number {
  const set = new Set(a.map(lc));
  return b.filter((x) => set.has(lc(x))).length;
}

/** Goal alignment between the viewer's "networking for" and the person's. */
function opportunityFit(viewer: User, person: Person): number {
  const mine = viewer.networkingFor ?? [];
  const theirs = person.openTo ?? [];
  if (!mine.length || !theirs.length) return 0;
  const theirsSet = new Set(theirs.map(lc));
  let matches = 0;
  for (const goal of mine) {
    const g = lc(goal);
    if (theirsSet.has(g) || (COMPLEMENTS[g] ?? []).some((c) => theirsSet.has(c))) matches += 1;
  }
  return Math.min(matches / OPPORTUNITY_SATURATE_AT, 1);
}

/** Recency of the last interaction: full within ~2 days, fading to 0 by ~30. */
function activityRecency(at?: string | null): number {
  if (!at) return 0;
  const then = new Date(at).getTime();
  if (Number.isNaN(then)) return 0;
  const days = (Date.now() - then) / 86_400_000;
  if (days <= 2) return 1;
  if (days >= 30) return 0;
  return 1 - (days - 2) / 28;
}

export function relevanceScore(viewer: User, person: Person, signals?: RelevanceSignals): RelevanceScore {
  const interests = Math.min(overlapCount(viewer.interests, person.interests), MAX_INTEREST_OVERLAP) / MAX_INTEREST_OVERLAP;
  const mutuals = Math.min((person.mutualConnections ?? 0) / MUTUALS_SATURATE_AT, 1);

  const sameCity = !!city(viewer.location) && city(viewer.location) === city(person.location);
  const sameCompany =
    !!viewer.company && !!person.company && viewer.company.trim().toLowerCase() === person.company.trim().toLowerCase();
  const proximity = Math.min((sameCity ? 0.6 : 0) + (sameCompany ? 0.4 : 0), 1);

  const opportunity = opportunityFit(viewer, person);
  const activity = activityRecency(signals?.lastActivityAt);

  const axes: RelevanceAxis[] = [
    { key: 'interests', label: 'Shared interests', value: interests, status: 'live' },
    { key: 'mutuals', label: 'Mutual connections', value: mutuals, status: 'live' },
    { key: 'proximity', label: 'Proximity', value: proximity, status: 'live' },
    { key: 'activity', label: 'Recent activity', value: activity, status: 'live' },
    { key: 'opportunity', label: 'Opportunity fit', value: opportunity, status: 'live' },
  ];

  const overall = Math.min(
    98,
    Math.round(
      FLOOR +
        interests * WEIGHTS.interests +
        mutuals * WEIGHTS.mutuals +
        proximity * WEIGHTS.proximity +
        opportunity * WEIGHTS.opportunity,
    ),
  );

  return { overall, axes };
}
