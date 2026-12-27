import { INTEREST_POOL, NETWORKING_GOALS } from '@/data/mock';
import type { EventFormat, GatheringDraft, GatheringIntent, NetworkEvent, Person, User } from '@/data/types';
import { heuristicScorer } from '@/services/matching/heuristic';
import { inferFocusFromText } from '@/services/matching/event-focus';
import { relevanceScore } from '@/services/matching/relevance';

/** Guest cap for a gathering. Named counts like "10 people" win over "small". */
export const GATHERING_MAX_SIZE = 12;
const DEFAULT_SIZE = 4;

const VIBES: { vibe: string; keywords: string[]; hour: number; title: (topic: string | null) => string }[] = [
  { vibe: 'dinner', keywords: ['dinner', 'supper', 'eat'], hour: 19, title: (t) => (t ? `${t} dinner` : 'Small dinner') },
  { vibe: 'breakfast', keywords: ['breakfast', 'brunch'], hour: 9, title: (t) => (t ? `${t} breakfast` : 'Breakfast') },
  { vibe: 'coffee', keywords: ['coffee', 'cafe', 'café'], hour: 10, title: (t) => (t ? `${t} coffee` : 'Coffee') },
  { vibe: 'drinks', keywords: ['drinks', 'cocktail', 'bar', 'wine'], hour: 18, title: (t) => (t ? `${t} drinks` : 'Drinks') },
  { vibe: 'lunch', keywords: ['lunch'], hour: 12, title: (t) => (t ? `${t} lunch` : 'Lunch') },
  { vibe: 'walk', keywords: ['walk', 'stroll'], hour: 17, title: (t) => (t ? `${t} walk` : 'A walk') },
  { vibe: 'salon', keywords: ['salon', 'conversation', 'roundtable'], hour: 18, title: (t) => (t ? `${t} salon` : 'A salon') },
  { vibe: 'mixer', keywords: ['mixer', 'hang', 'hangout'], hour: 18, title: (t) => (t ? `${t} mixer` : 'A hang') },
];

const ROLE_RULES: { label: string; keywords: string[] }[] = [
  { label: 'founders', keywords: ['founder', 'founders', 'ceo', 'co-founder', 'cofounder'] },
  { label: 'investors', keywords: ['investor', 'investors', 'angel', 'vc', 'venture', 'lp'] },
  { label: 'engineers', keywords: ['engineer', 'engineers', 'developer', 'cto'] },
  { label: 'designers', keywords: ['designer', 'designers', 'design lead'] },
  { label: 'pms', keywords: ['pm', 'product manager', 'product lead'] },
];

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function lc(s: string): string {
  return s.toLowerCase();
}

function wordish(blob: string, token: string): boolean {
  const t = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${t}(?:[^a-z0-9]|$)`, 'i').test(blob);
}

function atHour(day: Date, hour: number, minute = 0): Date {
  const d = new Date(day);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function nextWeekday(from: Date, weekday: number, weekOffset: number): Date {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  const delta = (weekday - d.getDay() + 7) % 7;
  const bump = weekOffset > 0 && delta === 0 ? 7 : delta === 0 && weekOffset === 0 ? 0 : delta + weekOffset * 7;
  d.setDate(d.getDate() + bump);
  return d;
}

function titleCaseWeekday(raw: string): string {
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

type GatheringDay = { day: Date; label: string };

function daysFrom(now: Date, days: number, label: string): GatheringDay {
  const day = new Date(now);
  day.setDate(day.getDate() + days);
  return { day, label };
}

function weekendDay(blob: string, now: Date): GatheringDay | null {
  if (/\bthis weekend\b/.test(blob)) {
    const saturday = nextWeekday(now, 6, 0);
    const day = saturday.getTime() <= now.getTime() ? nextWeekday(now, 6, 1) : saturday;
    return { day, label: 'This weekend' };
  }
  if (/\bnext weekend\b/.test(blob)) return { day: nextWeekday(now, 6, 1), label: 'Next weekend' };
  return null;
}

function relativeDay(blob: string, now: Date): GatheringDay | null {
  if (/\btonight\b/.test(blob)) return { day: new Date(now), label: 'Tonight' };
  if (/\btoday\b/.test(blob)) return { day: new Date(now), label: 'Today' };
  if (/\btomorrow\b/.test(blob)) return daysFrom(now, 1, 'Tomorrow');
  const weekend = weekendDay(blob, now);
  if (weekend) return weekend;
  if (/\bin\s+(a|one|1)\s+weeks?\b/.test(blob)) return daysFrom(now, 7, 'In a week');
  if (/\bin\s+(two|2)\s+weeks?\b/.test(blob)) return daysFrom(now, 14, 'In two weeks');

  const inDays = /\bin\s+(\d{1,2})\s+days?\b/.exec(blob);
  if (!inDays) return null;
  const days = Number(inDays[1]);
  return daysFrom(now, days, days === 1 ? 'Tomorrow' : `In ${days} days`);
}

function weekdayDay(blob: string, now: Date, vibeHour: number): GatheringDay | null {
  const nextWeek = /\bnext week\b/.test(blob);
  const next = /\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(blob);
  const thisWeekday = /\bthis\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(blob);
  const hit = next ?? thisWeekday ?? /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(blob);
  if (!hit) return null;

  const weekday = WEEKDAYS.indexOf(hit[1]);
  const name = titleCaseWeekday(hit[1]);
  if (next || (nextWeek && !thisWeekday)) {
    return { day: nextWeekday(now, weekday, 1), label: `Next ${name}` };
  }
  let day = nextWeekday(now, weekday, 0);
  if (!nextWeek && atHour(day, vibeHour).getTime() <= now.getTime()) {
    day = nextWeekday(now, weekday, 1);
  }
  return { day, label: thisWeekday ? `This ${name}` : name };
}

function monthDay(blob: string, now: Date, vibeHour: number): GatheringDay | null {
  const md =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/.exec(
      blob,
    );
  if (!md) return null;
  const month = MONTHS[md[1]];
  const date = Number(md[2]);
  if (month == null || date < 1 || date > 31) return null;
  const day = new Date(now.getFullYear(), month, date, vibeHour, 0, 0, 0);
  if (day.getTime() < now.getTime() - 12 * 3600_000) day.setFullYear(day.getFullYear() + 1);
  return { day, label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) };
}

function isoDay(blob: string, vibeHour: number): GatheringDay | null {
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(blob);
  if (!iso) return null;
  const day = new Date(`${iso[1]}T${String(vibeHour).padStart(2, '0')}:00:00`);
  return Number.isNaN(day.getTime()) ? null : { day, label: iso[1] };
}

function clockHour(hour: number, period: string | undefined): number {
  if (period === 'pm' && hour < 12) return hour + 12;
  if (period === 'am' && hour === 12) return 0;
  return hour;
}

function parseTime(blob: string, vibeHour: number) {
  const hm = /\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/.exec(blob);
  if (hm) return { hour: clockHour(Number(hm[1]), hm[3]), minute: Number(hm[2]) };
  const ap = /\b(\d{1,2})\s*(am|pm)\b/.exec(blob);
  if (ap) return { hour: clockHour(Number(ap[1]), ap[2]), minute: 0 };
  if (/\bnoon\b/.test(blob)) return { hour: 12, minute: 0 };
  if (/\bmorning\b/.test(blob)) return { hour: 10, minute: 0 };
  if (/\bafternoon\b/.test(blob)) return { hour: 15, minute: 0 };
  if (/\bevening\b/.test(blob)) return { hour: 18, minute: 0 };
  return { hour: vibeHour, minute: 0 };
}

function parseWhen(ask: string, vibeHour: number, now: Date): { startsAt: Date; label: string } {
  const blob = lc(ask);
  // Explicit dates override relative phrases. Named weekdays beat a generic "next week".
  const chosen =
    monthDay(blob, now, vibeHour) ??
    isoDay(blob, vibeHour) ??
    relativeDay(blob, now) ??
    weekdayDay(blob, now, vibeHour) ??
    (/\bnext week\b/.test(blob) ? daysFrom(now, 7, 'Next week') : null);
  const { hour, minute } = parseTime(blob, vibeHour);
  const day = chosen?.day;
  const label = chosen?.label;

  if (!day) {
    const suggested = new Date(now);
    suggested.setDate(suggested.getDate() + 1);
    const starts = atHour(suggested, hour, minute);
    return {
      startsAt: starts,
      label: `${starts.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}, ${starts.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} (suggested)`,
    };
  }

  const starts = atHour(day, hour, minute);
  const timeLabel = starts.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return { startsAt: starts, label: label ? `${label}, ${timeLabel}` : timeLabel };
}

function parseSize(ask: string): number {
  const blob = lc(ask);
  // Named counts beat vibe words ("small dinner with 10 people" → 10).
  const n =
    /\b(?:party|table|group|room)\s+(?:of|for)\s+(\d{1,2})\b/.exec(blob) ??
    /\b(?:with|for|of)\s+(\d{1,2})\b/.exec(blob) ??
    /\b(\d{1,2})\s*(?:people|persons|person|guests|folks|of us)\b/.exec(blob) ??
    /\b(?:about|around|~)\s*(\d{1,2})\b/.exec(blob);
  if (n) {
    const v = Number(n[1]);
    if (v >= 2) return Math.min(GATHERING_MAX_SIZE, v);
  }
  if (/\ba dozen\b/.test(blob)) return GATHERING_MAX_SIZE;
  if (/\ba few\b/.test(blob)) return 3;
  if (/\bsmall\b/.test(blob) || /\bintimate\b/.test(blob)) return 4;
  return DEFAULT_SIZE;
}

const CITY_STOP = new Set([
  'me', 'here', 'home', 'us', 'my', 'the', 'a', 'an', 'our',
  'people', 'folks', 'friends', 'guests', 'founders', 'investors',
]);

function parseCity(ask: string, fallback: string): string {
  // "near me" / "around here" means the viewer's city, not a place named Me.
  if (/\b(?:near|around|by|close to)\s+(?:me|here|home|us)\b/i.test(ask)) return fallback;
  const m =
    /\b(?:in|near|around)\s+([A-Z][A-Za-z.]+(?:\s+[A-Z][A-Za-z.]+){0,2})\b/.exec(ask) ??
    /\b(?:in|near|around)\s+([a-z][a-z.]+(?:\s+[a-z][a-z.]+){0,2})\b/i.exec(ask);
  if (!m) return fallback;
  const raw = m[1].replace(/\b(who|with|on|for|next|this|at)\b.*$/i, '').trim();
  if (!raw || raw.length < 2 || CITY_STOP.has(lc(raw))) return fallback;
  if (INTEREST_POOL.some((p) => lc(p) === lc(raw))) return fallback;
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseFormat(ask: string): EventFormat {
  return /\b(zoom|virtual|online|remote|video)\b/i.test(ask) ? 'Virtual' : 'In person';
}

function parseOpenTo(ask: string): string[] {
  const blob = lc(ask);
  return NETWORKING_GOALS.filter((g) => wordish(blob, g) || (g === 'Investing' && /\bangel/.test(blob)));
}

function parseRoles(ask: string): string[] {
  const blob = lc(ask);
  return ROLE_RULES.filter((r) => r.keywords.some((k) => wordish(blob, k))).map((r) => r.label);
}

function pickVibe(ask: string): (typeof VIBES)[number] {
  const blob = lc(ask);
  return VIBES.find((v) => v.keywords.some((k) => blob.includes(k))) ?? VIBES[0];
}

function rankForViewer(viewer: User, people: Person[]): Person[] {
  return people
    .map((p) => {
      const { reason } = heuristicScorer.score(
        { interests: viewer.interests, location: viewer.location },
        {
          interests: p.interests,
          openTo: p.openTo,
          location: p.location,
          mutualConnections: p.mutualConnections,
        },
      );
      return { ...p, matchScore: relevanceScore(viewer, p).overall, matchReason: reason };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

/**
 * Heuristic parse of a gathering ask. Missing pieces stay empty (except a
 * suggested time) — we do not invent a venue.
 */
export function parseGatheringAsk(ask: string, viewer: User, now = new Date()): GatheringIntent {
  const trimmed = ask.trim();
  const vibe = pickVibe(trimmed);
  const interests = inferFocusFromText(trimmed);
  const topic = interests[0] ?? null;
  const when = parseWhen(trimmed, vibe.hour, now);
  const title = vibe.title(topic);
  const city = parseCity(trimmed, viewer.location?.split(',')[0]?.trim() ?? '');
  return {
    ask: trimmed,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    vibe: vibe.vibe,
    startsAt: when.startsAt.toISOString(),
    whenLabel: when.label,
    venue: '',
    city,
    format: parseFormat(trimmed),
    size: parseSize(trimmed),
    interests,
    openTo: parseOpenTo(trimmed),
    roles: parseRoles(trimmed),
  };
}

function roleHits(person: Person, roles: string[]): boolean {
  const blob = lc(`${person.headline} ${person.company} ${person.interests.join(' ')} ${person.openTo.join(' ')}`);
  return roles.some((role) => {
    const rule = ROLE_RULES.find((r) => r.label === role);
    return rule ? rule.keywords.some((k) => blob.includes(k)) : blob.includes(role);
  });
}

function cityHits(person: Person, city: string): boolean {
  if (!city) return false;
  const a = person.location.split(',')[0]?.trim().toLowerCase() ?? '';
  const b = city.split(',')[0]?.trim().toLowerCase() ?? '';
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
}

function reasonFor(person: Person, intent: GatheringIntent, connected: boolean): string {
  const overlap = person.interests.filter((i) => intent.interests.some((t) => lc(t) === lc(i)));
  if (overlap.length) return `${overlap[0]} — fits this ${intent.vibe}`;
  if (intent.roles.length && roleHits(person, intent.roles)) return `Reads as a ${intent.roles[0]}`;
  const open = person.openTo.find((o) => intent.openTo.some((t) => lc(t) === lc(o)));
  if (open) return `Open to ${open}`;
  if (connected) return 'Already in your network';
  if (cityHits(person, intent.city)) return `Also in ${intent.city.split(',')[0]}`;
  return person.matchReason || 'Worth a seat';
}

/** Rank people against a gathering intent. Connected folks bubble up. */
export function assembleGathering(
  intent: GatheringIntent,
  viewer: User,
  people: Person[],
  connectedIds: Set<string>,
): GatheringDraft {
  const synthetic: User = {
    ...viewer,
    interests: intent.interests.length ? intent.interests : viewer.interests,
    location: intent.city || viewer.location,
  };
  const ranked = rankForViewer(synthetic, people).map((p) => {
    let boost = 0;
    if (connectedIds.has(p.id)) boost += 12;
    if (cityHits(p, intent.city)) boost += 8;
    if (roleHits(p, intent.roles)) boost += 10;
    if (p.openTo.some((o) => intent.openTo.some((t) => lc(t) === lc(o)))) boost += 6;
    if (p.interests.some((i) => intent.interests.some((t) => lc(t) === lc(i)))) boost += 8;
    return {
      ...p,
      matchScore: Math.min(98, p.matchScore + boost),
      matchReason: reasonFor(p, intent, connectedIds.has(p.id)),
    };
  });
  ranked.sort((a, b) => b.matchScore - a.matchScore);
  const seen = new Set<string>();
  const unique = ranked.filter((p) => {
    if (p.id === viewer.id) return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const size = Math.min(GATHERING_MAX_SIZE, Math.max(2, intent.size));
  const guests = unique.slice(0, size);
  const guestIds = new Set(guests.map((g) => g.id));
  return {
    ...intent,
    guests,
    alternates: unique.filter((p) => !guestIds.has(p.id)).slice(0, 6),
  };
}

/** A NetworkEvent the invite modal can draft against, before we persist. */
export function previewEvent(draft: GatheringDraft, host: string): NetworkEvent {
  const startsAt = draft.startsAt ?? new Date(Date.now() + 36 * 3600_000).toISOString();
  return {
    id: 'gathering-preview',
    title: draft.title,
    host,
    source: 'network',
    cover: '',
    startsAt,
    venue: draft.venue,
    city: draft.city,
    format: draft.format,
    price: 'Free',
    attendeeCount: draft.guests.length + 1,
    attendeeAvatars: draft.guests.map((g) => g.avatar).filter(Boolean).slice(0, 4),
    tags: draft.interests.length ? draft.interests : ['Sidebarr'],
    goingFriends: 0,
    attending: true,
  };
}
