import type { NetworkEvent, Person, User } from '@/data/types';

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

/** Natural-language list: "Maya, Daniel & Sofia". */
function nameList(people: Person[]): string {
  const names = people.map((p) => firstName(p.name));
  if (names.length <= 1) return names[0] ?? 'there';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/** The interest most of the selected people share, if any. */
function commonTheme(people: Person[]): string | null {
  const counts = new Map<string, number>();
  people.forEach((p) => p.interests.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
  let best: string | null = null;
  let bestN = 1;
  for (const [tag, n] of counts) {
    if (n > bestN) {
      best = tag;
      bestN = n;
    }
  }
  return best;
}

function whenPhrase(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'soon';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

/**
 * Draft a group invite the user can edit before it opens the chat. Personalized
 * from the event and the people selected (their shared interest, the date and
 * venue). This is the seam where the match-agent LLM can write the copy later —
 * the call site just takes a string.
 */
export function draftGroupInvite(user: User, people: Person[], event: NetworkEvent, variant = 0): string {
  const me = firstName(user.name);
  const names = nameList(people);
  const theme = commonTheme(people);
  const when = whenPhrase(event.startsAt);
  const where = event.venue && event.city ? `${event.venue}, ${event.city}` : event.city || event.venue || '';

  const openers = [
    `Hey ${names}! ${me} here.`,
    `Hi ${names} — ${me} here.`,
    `${names} 👋 — ${me} here.`,
  ];
  const hosted = event.source === 'network';
  const pitch = hosted
    ? theme
      ? `I'm putting together a small ${theme} gathering — "${event.title}" (${when}${where ? ` · ${where}` : ''}). Thought of you.`
      : `I'm putting together "${event.title}" (${when}${where ? ` · ${where}` : ''}). Thought of you.`
    : theme
      ? `Since we're all into ${theme}, I thought "${event.title}" (${when}${where ? ` · ${where}` : ''}) would be a great one to hit together.`
      : `"${event.title}" is happening ${when}${where ? ` at ${where}` : ''} and I thought it'd be a great one for us to go to together.`;
  const asks = hosted
    ? [
        `Can you make it? Reply here and we'll lock it.`,
        `Would love you there — reply in this chat if you're in.`,
        `If it works, say so here and we'll set the table.`,
      ]
    : [
        `Who's in? Figured we could meet up beforehand.`,
        `Want to go as a group? Happy to grab tickets.`,
        `Should we make it a plan? Would be fun to go together.`,
      ];

  const v = variant % openers.length;
  return `${openers[v]} ${pitch} ${asks[variant % asks.length]}`;
}
