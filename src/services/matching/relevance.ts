import type { Person, RelevanceAxis, RelevanceScore, User } from '@/data/types';

/**
 * Per-person relevance breakdown for the radar chart on the Networking tab.
 *
 * Three axes are backed by real, always-available signals (interest overlap,
 * the mutual-connections graph count, and standardized location/company
 * proximity). Two axes — recent activity and opportunity fit — are genuine
 * product signals we don't compute yet; per the feature brief we render them as
 * clearly-labeled "coming soon" placeholders rather than fabricating numbers.
 *
 * Runs identically over mock data and live Supabase data (it only reads fields
 * present on User/Person), preserving the app's mock-fallback convention.
 */

// The single "Match" score (0–100): a base floor plus interest-dominant
// weights, so a strong shared-interest overlap already reads high before the
// graph (mutuals) and proximity fill in. FLOOR + weights = 100, capped at 98.
const FLOOR = 10;
const WEIGHTS = { interests: 62, mutuals: 18, proximity: 10 } as const;
const MAX_INTEREST_OVERLAP = 2; // 2+ shared interests counts as a full overlap
const MUTUALS_SATURATE_AT = 12;

function city(location?: string | null): string {
  return (location ?? '').split(',')[0].trim().toLowerCase();
}

function overlapCount(a: string[], b: string[]): number {
  const set = new Set(a.map((x) => x.toLowerCase()));
  return b.filter((x) => set.has(x.toLowerCase())).length;
}

export function relevanceScore(viewer: User, person: Person): RelevanceScore {
  const interests = Math.min(overlapCount(viewer.interests, person.interests), MAX_INTEREST_OVERLAP) / MAX_INTEREST_OVERLAP;
  const mutuals = Math.min((person.mutualConnections ?? 0) / MUTUALS_SATURATE_AT, 1);

  const sameCity = !!city(viewer.location) && city(viewer.location) === city(person.location);
  const sameCompany =
    !!viewer.company && !!person.company && viewer.company.trim().toLowerCase() === person.company.trim().toLowerCase();
  const proximity = Math.min((sameCity ? 0.6 : 0) + (sameCompany ? 0.4 : 0), 1);

  const axes: RelevanceAxis[] = [
    { key: 'interests', label: 'Shared interests', value: interests, status: 'live' },
    { key: 'mutuals', label: 'Mutual connections', value: mutuals, status: 'live' },
    { key: 'proximity', label: 'Proximity', value: proximity, status: 'live' },
    { key: 'activity', label: 'Recent activity', value: 0, status: 'soon' },
    { key: 'opportunity', label: 'Opportunity fit', value: 0, status: 'soon' },
  ];

  const overall = Math.min(
    98,
    Math.round(FLOOR + interests * WEIGHTS.interests + mutuals * WEIGHTS.mutuals + proximity * WEIGHTS.proximity),
  );

  return { overall, axes };
}
