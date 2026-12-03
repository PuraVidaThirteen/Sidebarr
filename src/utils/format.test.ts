/**
 * Event lists drop events once the start time has passed.
 *
 *   npx tsx src/utils/format.test.ts
 */
import { isEventPast, visibleEvents } from './format';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const now = Date.parse('2026-12-02T16:13:00-08:00');
const breakfast = '2026-12-01T08:30:00.000Z';
const upcoming = '2026-12-04T18:00:00.000Z';

check('yesterday morning is past', isEventPast(breakfast, now));
check('a later event is not past', !isEventPast(upcoming, now));
check(
  'lists leave out events that already started',
  visibleEvents([{ id: 'past', startsAt: breakfast }, { id: 'next', startsAt: upcoming }], now).map((e) => e.id).join() ===
    'next',
);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nformat ok');
