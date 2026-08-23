import { INTEREST_POOL } from '@/data/mock';
import type { Constellation, NetworkEvent, User } from '@/data/types';

/**
 * Place sourced events onto the map only when they match the viewer's city
 * and at least one selected focus area. Ingest historically tagged events as
 * "Luma" / "Eventbrite" / "Networking", so we also infer focus labels from
 * title, host, and any real tags already on the row.
 */

const SOURCE_NOISE = new Set(['luma', 'eventbrite', 'networking', 'network', 'discovery', 'from the web']);

type FocusRule = { label: string; aliases: string[]; keywords: string[] };

const FOCUS_RULES: FocusRule[] = [
  {
    label: 'AI / ML',
    aliases: ['ai / ml', 'ai/ml', 'ai', 'ml', 'machine learning'],
    keywords: [
      'artificial intelligence',
      'machine learning',
      'deep learning',
      'neural',
      'generative ai',
      'genai',
      'openai',
      'anthropic',
      'copilot',
      ' llm',
      'gpt',
    ],
  },
  {
    label: 'Fintech',
    aliases: ['fintech', 'finance'],
    keywords: ['fintech', 'finance', 'banking', 'payments', 'stripe'],
  },
  {
    label: 'Design',
    aliases: ['design', 'designers'],
    keywords: ['design', 'figma', 'ux ', ' ui', 'product design'],
  },
  {
    label: 'Founders',
    aliases: ['founders', 'founder'],
    keywords: ['founder', 'startup', 'ceo', 'co-founder', 'cofounder'],
  },
  {
    label: 'Product',
    aliases: ['product'],
    keywords: ['product manager', 'product lead', 'product '],
  },
  {
    label: 'Growth',
    aliases: ['growth', 'go-to-market', 'gtm'],
    keywords: ['growth', 'gtm', 'go-to-market', 'go to market'],
  },
  {
    label: 'Web3',
    aliases: ['web3', 'crypto'],
    keywords: ['web3', 'crypto', 'nft', 'blockchain', 'defi'],
  },
  {
    label: 'Climate',
    aliases: ['climate'],
    keywords: ['climate', 'sustainability', 'climate tech'],
  },
  {
    label: 'Healthtech',
    aliases: ['healthtech', 'health'],
    keywords: ['healthtech', 'health tech', 'biotech', 'medtech', 'healthcare'],
  },
  {
    label: 'Marketing',
    aliases: ['marketing'],
    keywords: ['marketing', 'brand'],
  },
  {
    label: 'Engineering',
    aliases: ['engineering', 'engineers'],
    keywords: ['engineer', 'developer', 'infra', 'devops'],
  },
  {
    label: 'Investing',
    aliases: ['investing', 'investors'],
    keywords: ['investor', 'venture', ' vc', 'angel', 'fund'],
  },
  {
    label: 'Sales',
    aliases: ['sales'],
    keywords: ['sales', 'bdr', 'account executive'],
  },
  {
    label: 'Community',
    aliases: ['community'],
    keywords: ['community', 'meetup', 'mixer', 'networking'],
  },
];

const CITY_ALIASES: Record<string, string> = {
  sf: 'san francisco',
  'san fran': 'san francisco',
  'san francisco': 'san francisco',
  nyc: 'new york',
  'new york city': 'new york',
  'new york': 'new york',
  la: 'los angeles',
  'los angeles': 'los angeles',
};

function lc(s: string): string {
  return s.trim().toLowerCase();
}

function cityKey(value?: string | null): string {
  const raw = lc((value ?? '').split(',')[0]);
  if (!raw) return '';
  if (raw.includes('san francisco')) return 'san francisco';
  if (raw.includes('new york')) return 'new york';
  if (raw.includes('los angeles')) return 'los angeles';
  return CITY_ALIASES[raw] ?? raw;
}

function keysFor(label: string): Set<string> {
  const n = lc(label);
  for (const rule of FOCUS_RULES) {
    if (lc(rule.label) === n || rule.aliases.includes(n)) {
      return new Set([lc(rule.label), ...rule.aliases]);
    }
  }
  return new Set([n]);
}

function labelsMatch(a: string, b: string): boolean {
  const left = keysFor(a);
  for (const k of keysFor(b)) {
    if (left.has(k)) return true;
  }
  return false;
}

function hasKeyword(blob: string, keyword: string): boolean {
  const k = keyword.toLowerCase();
  if (k.length <= 3 || k.startsWith(' ') || k.endsWith(' ')) {
    const token = k.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${token}(?:[^a-z0-9]|$)`, 'i').test(blob);
  }
  return blob.includes(k);
}

export function inferFocusTags(event: Pick<NetworkEvent, 'title' | 'host' | 'tags'>): string[] {
  const stored = event.tags.filter((t) => !SOURCE_NOISE.has(lc(t)));
  const blob = `${event.title} ${event.host} ${stored.join(' ')}`.toLowerCase();
  const found: string[] = [];

  for (const tag of stored) {
    const poolHit = INTEREST_POOL.find((p) => labelsMatch(p, tag));
    const label = poolHit ?? FOCUS_RULES.find((r) => labelsMatch(r.label, tag))?.label;
    if (label && !found.some((f) => labelsMatch(f, label))) found.push(label);
  }

  for (const rule of FOCUS_RULES) {
    if (found.some((f) => labelsMatch(f, rule.label))) continue;
    const hit =
      stored.some((t) => labelsMatch(t, rule.label)) || rule.keywords.some((k) => hasKeyword(blob, k));
    if (hit) found.push(rule.label);
  }

  return found;
}

export function isVirtualEvent(event: Pick<NetworkEvent, 'city' | 'format'>): boolean {
  return event.format === 'Virtual' || /^(online|virtual)$/i.test(event.city.trim());
}

export function sameCity(a?: string | null, b?: string | null): boolean {
  const left = cityKey(a);
  const right = cityKey(b);
  return !!left && !!right && left === right;
}

export function sharesFocus(a: string[], b: string[]): boolean {
  return a.some((x) => b.some((y) => labelsMatch(x, y)));
}

/** Sourced events need the viewer's city (or virtual) plus a selected focus tag. */
export function eventFitsViewer(event: NetworkEvent, viewer: User): boolean {
  const virtual = isVirtualEvent(event);
  const cityOk = virtual || !viewer.location || sameCity(event.city, viewer.location);
  if (event.source === 'network') return cityOk || virtual;

  const userFocus = viewer.interests ?? [];
  if (!userFocus.length) return false;
  if (!cityOk) return false;
  return sharesFocus(inferFocusTags(event), userFocus);
}

export function eventsForConstellation(
  events: NetworkEvent[],
  constellation: Constellation,
  viewer: User,
): NetworkEvent[] {
  return events
    .filter((event) => {
      if (!eventFitsViewer(event, viewer)) return false;
      if (constellation.kind === 'location') {
        return !isVirtualEvent(event) && sameCity(event.city, constellation.label);
      }
      return sharesFocus(inferFocusTags(event), [constellation.label]);
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
