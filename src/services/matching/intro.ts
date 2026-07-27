import type { Person, User } from '@/data/types';

/**
 * Draft a short, personalized connection intro the user can edit before
 * sending. Composed from the same signals the matcher already surfaces (shared
 * interests, the match reason, what the person is open to), so it reads like a
 * real, specific note rather than a generic "let's connect".
 *
 * `variant` lets the UI regenerate alternate phrasings. This is the seam where
 * an LLM (the match-agent Edge Function) can later write the copy — the call
 * site just takes a string, so swapping in a live model needs no UI change.
 */
export function draftIntro(user: User, person: Person, variant = 0): string {
  const me = firstName(user.name);
  const them = firstName(person.name);
  const overlap = sharedInterests(user.interests, person.interests);
  const interestPhrase =
    overlap.length >= 2
      ? `${overlap[0]} and ${overlap[1]}`
      : overlap.length === 1
        ? overlap[0]
        : (person.interests[0] ?? 'what you’re building');
  const openTo = person.openTo?.[0]?.toLowerCase();

  const openers = [`Hi ${them}, I’m ${me} —`, `Hey ${them} — ${me} here.`, `Hi ${them}! ${me} here.`];

  const middles = [
    overlap.length
      ? `we’re both into ${interestPhrase}${person.company ? `, and I’ve been meaning to reach out` : ''}.`
      : `${person.company ? `your work at ${person.company} caught my eye` : 'your profile caught my eye'}.`,
    `I came across your profile and loved the overlap around ${interestPhrase}.`,
    `${capitalize(person.matchReason)} — that really resonated with me.`,
  ];

  const asks = openTo
    ? [`Saw you’re open to ${openTo} — would love to connect.`, `Would be great to connect, especially around ${openTo}.`]
    : [`Would love to connect and swap notes.`, `Would be great to connect.`];

  const v = variant % openers.length;
  return `${openers[v]} ${middles[v]} ${asks[variant % asks.length]}`;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function sharedInterests(a: string[], b: string[]): string[] {
  const set = new Set(a.map((x) => x.toLowerCase()));
  return b.filter((x) => set.has(x.toLowerCase()));
}
