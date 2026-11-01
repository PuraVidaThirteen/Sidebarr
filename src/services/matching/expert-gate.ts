import { inferFocusFromText, sharesFocus } from '@/services/matching/event-focus';

/**
 * Paid sessions open per subject, and only once that subject is real:
 * at least one admitted expert, and enough expert answers that a member
 * is not buying an empty room.
 *
 * The answer itself stays free. The price is the follow-up session.
 */

export const SESSION_MINUTES = 25;
export const SESSION_PRICE_CENTS = 7500;
export const EXPERT_SHARE_CENTS = 6000;
export const PLATFORM_SHARE_CENTS = 1500;
export const ANSWERS_TO_OPEN_SESSIONS = 3;

export function formatUsd(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function sessionGate(expertCount: number, answerCount: number): { open: boolean; remaining: number } {
  const remaining = Math.max(0, ANSWERS_TO_OPEN_SESSIONS - answerCount);
  return { open: expertCount > 0 && remaining === 0, remaining };
}

export function describeSessionGate(expertCount: number, answerCount: number): {
  open: boolean;
  remaining: number;
  title: string;
  detail: string;
} {
  const gate = sessionGate(expertCount, answerCount);
  const price = `${formatUsd(SESSION_PRICE_CENTS)} for ${SESSION_MINUTES} minutes`;
  if (gate.open) {
    return {
      ...gate,
      title: price,
      detail: `The expert receives ${formatUsd(EXPERT_SHARE_CENTS)}. Sidebarr keeps ${formatUsd(PLATFORM_SHARE_CENTS)}.`,
    };
  }
  if (expertCount < 1) {
    return {
      ...gate,
      title: 'Waiting on an expert',
      detail: 'Anyone can state a problem. Paid sessions open after an expert is admitted and three answers are in.',
    };
  }
  if (gate.remaining === 1) {
    return {
      ...gate,
      title: 'One more answer opens sessions',
      detail: `Then a session is ${price}.`,
    };
  }
  return {
    ...gate,
    title: `${gate.remaining} more answers open sessions`,
    detail: `Then a session is ${price}.`,
  };
}

export function subjectChipLabel(snapshot: {
  subject: string;
  open: boolean;
  expertCount: number;
  remaining: number;
}): string {
  if (snapshot.open) return `${snapshot.subject} · ${formatUsd(SESSION_PRICE_CENTS)}`;
  if (snapshot.expertCount < 1) return `${snapshot.subject} · needs an expert`;
  if (snapshot.remaining === 1) return `${snapshot.subject} · 1 answer to go`;
  return `${snapshot.subject} · ${snapshot.remaining} answers to go`;
}

/** The claim matches a subject already on the profile, so admission can be immediate. */
export function profileCoversSubject(
  profile: { interests?: string[]; expertise?: string[]; headline?: string },
  subject: string,
): boolean {
  if (sharesFocus(profile.expertise ?? [], [subject])) return true;
  if (sharesFocus(profile.interests ?? [], [subject])) return true;
  return sharesFocus(inferFocusFromText(profile.headline ?? ''), [subject]);
}

/**
 * Closest to the viewer first: a problem whose author or answering experts
 * sit in this constellation, then the ones with more expert voices, then newest.
 */
export function rankProblems<T extends { id: string; authorId: string; createdAt: string }>(
  problems: T[],
  memberIds: string[],
  expertIdsByProblem: Map<string, string[]>,
): T[] {
  const members = new Set(memberIds);
  const score = (problem: T) => {
    const experts = expertIdsByProblem.get(problem.id) ?? [];
    const knownAuthor = members.has(problem.authorId) ? 2 : 0;
    const knownExpert = experts.some((id) => members.has(id)) ? 1 : 0;
    return knownAuthor + knownExpert + Math.min(experts.length, 3);
  };
  return [...problems].sort((a, b) => {
    const delta = score(b) - score(a);
    if (delta !== 0) return delta;
    return b.createdAt.localeCompare(a.createdAt);
  });
}
