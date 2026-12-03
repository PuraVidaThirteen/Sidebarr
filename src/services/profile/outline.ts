import { INTEREST_POOL } from '@/data/mock';
import type { ExperienceEntry } from '@/data/types';

export const MAX_EXPERIENCE = 4;
export const MAX_EXPERTISE = 6;
export const MAX_SUMMARY = 160;
const MIN_YEAR = 1970;

export type ExperienceDraft = {
  id: string;
  role: string;
  organization: string;
  startYear: string;
  endYear: string;
  current: boolean;
  summary: string;
};

export function currentYear(now = new Date()): number {
  return now.getFullYear();
}

export function newExperienceId(): string {
  return `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function blankExperienceDraft(): ExperienceDraft {
  return { id: newExperienceId(), role: '', organization: '', startYear: '', endYear: '', current: true, summary: '' };
}

export function experienceSpan(entry: ExperienceEntry): string {
  return `${entry.startYear}–${entry.endYear == null ? 'Present' : entry.endYear}`;
}

/** Keep catalog labels only, in the order the person chose them. */
export function normalizeExpertise(labels: string[] | null | undefined): string[] {
  const allowed = new Set<string>(INTEREST_POOL);
  const out: string[] = [];
  for (const label of labels ?? []) {
    const trimmed = label.trim();
    if (!allowed.has(trimmed) || out.includes(trimmed)) continue;
    out.push(trimmed);
    if (out.length >= MAX_EXPERTISE) break;
  }
  return out;
}

/** Empty is fine. Anything else must be a linkedin.com/in profile. */
export function normalizeLinkedinUrl(raw: string | null | undefined): { url: string | null; error: string | null } {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return { url: null, error: null };
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { url: null, error: 'Use a LinkedIn profile link, like linkedin.com/in/your-name.' };
  }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (host !== 'linkedin.com') {
    return { url: null, error: 'That link is not a LinkedIn profile.' };
  }
  const parts = parsed.pathname.split('/').filter(Boolean);
  const slug = parts[1]?.replace(/\/$/, '');
  if (parts[0] !== 'in' || !slug) {
    return { url: null, error: 'Use a link to a LinkedIn profile, like linkedin.com/in/your-name.' };
  }
  return { url: `https://www.linkedin.com/in/${slug}`, error: null };
}

/** Lowercased /in/ slug, or null when the value is not a profile link. */
export function linkedinSlug(raw: string | null | undefined): string | null {
  const { url } = normalizeLinkedinUrl(raw);
  if (!url) return null;
  const slug = url.slice(url.toLowerCase().indexOf('/in/') + 4).toLowerCase();
  return slug || null;
}

export function draftsFromExperience(entries: ExperienceEntry[]): ExperienceDraft[] {
  return entries.map((entry) => ({
    id: entry.id,
    role: entry.role,
    organization: entry.organization,
    startYear: String(entry.startYear),
    endYear: entry.endYear == null ? '' : String(entry.endYear),
    current: entry.endYear == null,
    summary: entry.summary,
  }));
}

function yearInRange(year: number, now: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= now + 1;
}

/** Strict parse for the edit form. A blank row is skipped. A half-filled row is an error. */
export function parseExperienceDrafts(
  drafts: ExperienceDraft[],
  now = new Date(),
): { entries: ExperienceEntry[]; error: string | null } {
  const year = currentYear(now);
  const entries: ExperienceEntry[] = [];
  for (const draft of drafts) {
    const role = draft.role.trim();
    const organization = draft.organization.trim();
    const summary = draft.summary.trim().slice(0, MAX_SUMMARY);
    const startRaw = draft.startYear.trim();
    const endRaw = draft.endYear.trim();
    if (!role && !organization && !summary && !startRaw && !endRaw) continue;
    if (!role || !organization || !startRaw) {
      return { entries: [], error: 'Each role needs a title, an organization, and a start year.' };
    }
    const startYear = Number(startRaw);
    if (!yearInRange(startYear, year)) {
      return { entries: [], error: `Start year needs to be between ${MIN_YEAR} and ${year}.` };
    }
    let endYear: number | null = null;
    if (!draft.current) {
      if (!endRaw) return { entries: [], error: 'Add an end year, or mark the role as current.' };
      endYear = Number(endRaw);
      if (!yearInRange(endYear, year) || endYear < startYear) {
        return { entries: [], error: 'End year needs to be the start year or later.' };
      }
    }
    entries.push({ id: draft.id, role, organization, startYear, endYear, summary });
    if (entries.length > MAX_EXPERIENCE) {
      return { entries: [], error: `Keep it to ${MAX_EXPERIENCE} roles.` };
    }
  }
  entries.sort((a, b) => {
    if ((a.endYear == null) !== (b.endYear == null)) return a.endYear == null ? -1 : 1;
    return b.startYear - a.startYear;
  });
  return { entries, error: null };
}

/** Lenient read from a stored jsonb value. Incomplete rows are dropped. */
export function normalizeExperience(value: unknown): ExperienceEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: ExperienceEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const draft: ExperienceDraft = {
      id: typeof row.id === 'string' && row.id ? row.id : `exp-${entries.length}`,
      role: typeof row.role === 'string' ? row.role : '',
      organization: typeof row.organization === 'string' ? row.organization : '',
      startYear: row.startYear == null ? '' : String(row.startYear),
      endYear: row.endYear == null ? '' : String(row.endYear),
      current: row.endYear == null || row.endYear === '',
      summary: typeof row.summary === 'string' ? row.summary : '',
    };
    const parsed = parseExperienceDrafts([draft]);
    if (parsed.entries[0]) entries.push(parsed.entries[0]);
  }
  return parseExperienceDrafts(
    entries.map((entry) => ({
      id: entry.id,
      role: entry.role,
      organization: entry.organization,
      startYear: String(entry.startYear),
      endYear: entry.endYear == null ? '' : String(entry.endYear),
      current: entry.endYear == null,
      summary: entry.summary,
    })),
  ).entries;
}
