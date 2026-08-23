/** "Wed, Jul 29 · 6:30 PM" style formatting for event times. */
export function formatEventDate(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

/** Compact relative day label: Today / Tomorrow / Yesterday / weekday. */
export function relativeDay(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(d) - startOf(now)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days < 0) return 'Ended';
  if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Compact "time ago" label: now / 5m / 3h / 2d / Jul 12. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const secs = Math.max(0, (Date.now() - then) / 1000);
  if (secs < 60) return 'now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Past events stay visible (grayed) for this long, then drop off lists. */
export const EVENT_GRACE_MS = 2 * 24 * 60 * 60 * 1000;

export function isEventPast(iso: string, now = Date.now()): boolean {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t < now;
}

/** True once the start time is more than two days ago — hide from feeds. */
export function isEventExpired(iso: string, now = Date.now()): boolean {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && now > t + EVENT_GRACE_MS;
}

export function visibleEvents<T extends { startsAt: string }>(events: T[], now = Date.now()): T[] {
  return events
    .filter((e) => !isEventExpired(e.startsAt, now))
    .sort((a, b) => {
      const ap = isEventPast(a.startsAt, now);
      const bp = isEventPast(b.startsAt, now);
      if (ap !== bp) return ap ? 1 : -1;
      return a.startsAt.localeCompare(b.startsAt);
    });
}
