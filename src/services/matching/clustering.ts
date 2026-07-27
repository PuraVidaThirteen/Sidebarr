import { Ionicons } from '@expo/vector-icons';

import type { ThemeColor } from '@/constants/theme';
import type { Constellation, ConstellationKind, Person, User } from '@/data/types';

import { relevanceScore } from './relevance';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Group the viewer's network into constellations by shared, standardized
 * attributes — v1 uses exact-match grouping (no new infra), which works because
 * company/location are already standardized (companies.ts / places.ts) and
 * interests come from a fixed pool. Embedding-similarity clustering (pgvector)
 * that would merge "AI" with "machine learning" is the flagged v2 step.
 *
 * Constellations are NOT mutually exclusive: a person can belong to several.
 */

// Role buckets, matched against a person's headline by keyword. Order matters —
// first match wins so each person lands in one role.
const ROLE_RULES: { label: string; keywords: string[] }[] = [
  { label: 'Founders', keywords: ['founder', 'ceo', 'co-founder', 'cofounder'] },
  { label: 'Investors', keywords: ['investor', 'vc', 'venture', 'angel', 'partner', 'capital'] },
  { label: 'Engineers', keywords: ['engineer', 'developer', 'cto', 'infrastructure', 'ml engineer'] },
  { label: 'Designers', keywords: ['design', 'designer', 'ux', 'ui'] },
  { label: 'Product', keywords: ['product', 'pm ', 'product lead', 'product manager'] },
  { label: 'Go-to-market', keywords: ['gtm', 'sales', 'marketing', 'growth', 'partnerships'] },
  { label: 'Community', keywords: ['community', 'organizer', 'connector'] },
];

const MIN_CLUSTER_SIZE = 2;
const MAX_CONSTELLATIONS = 8;

function city(location: string): string {
  return location.split(',')[0].trim();
}

function roleFor(headline: string): string | null {
  const h = headline.toLowerCase();
  for (const rule of ROLE_RULES) {
    if (rule.keywords.some((k) => h.includes(k))) return rule.label;
  }
  return null;
}

/** Build the viewer's constellations, most-relevant first, capped for legibility. */
export function buildConstellations(viewer: User, people: Person[]): Constellation[] {
  const relevance = new Map(people.map((p) => [p.id, relevanceScore(viewer, p).overall]));

  // Bucket people by every attribute they carry. Key ⇒ member ids.
  const buckets = new Map<string, { label: string; kind: ConstellationKind; ids: string[] }>();
  const add = (kind: ConstellationKind, label: string, id: string) => {
    if (!label) return;
    const key = `${kind}:${label.toLowerCase()}`;
    const b = buckets.get(key) ?? { label, kind, ids: [] };
    b.ids.push(id);
    buckets.set(key, b);
  };

  for (const p of people) {
    p.interests.forEach((tag) => add('interest', tag, p.id));
    if (p.company) add('company', p.company.trim(), p.id);
    if (p.location) add('location', city(p.location), p.id);
    const role = roleFor(p.headline);
    if (role) add('role', role, p.id);
  }

  const constellations: Constellation[] = [];
  const seenMemberSets = new Set<string>();

  const ranked = [...buckets.values()]
    .filter((b) => b.ids.length >= MIN_CLUSTER_SIZE)
    .map((b) => {
      const memberIds = [...new Set(b.ids)].sort((a, c) => (relevance.get(c) ?? 0) - (relevance.get(a) ?? 0));
      const agg = memberIds.reduce((s, id) => s + (relevance.get(id) ?? 0), 0) / memberIds.length;
      return { ...b, memberIds, relevance: Math.round(agg) };
    })
    // Size first (bigger clusters read as more meaningful), then relevance.
    .sort((a, b) => b.memberIds.length - a.memberIds.length || b.relevance - a.relevance);

  for (const b of ranked) {
    // Drop clusters whose exact member set we've already shown under a
    // higher-priority label (e.g. an interest and a role covering the same 3).
    const sig = b.memberIds.slice().sort().join(',');
    if (seenMemberSets.has(sig)) continue;
    seenMemberSets.add(sig);
    constellations.push({
      id: `${b.kind}:${b.label}`,
      label: b.label,
      kind: b.kind,
      memberIds: b.memberIds,
      relevance: b.relevance,
    });
    if (constellations.length >= MAX_CONSTELLATIONS) break;
  }

  return constellations;
}

/**
 * Categorical color per constellation kind — mapped to existing theme tokens
 * (never hardcoded hex), so the palette stays consistent in light and dark.
 */
export const KIND_COLOR: Record<ConstellationKind, ThemeColor> = {
  interest: 'primary',
  company: 'warning',
  location: 'success',
  role: 'accent',
};

export const KIND_ICON: Record<ConstellationKind, IconName> = {
  interest: 'sparkles',
  company: 'business',
  location: 'location',
  role: 'briefcase',
};
