/**
 * Runnable parser checks for gathering asks.
 *
 *   npx tsx src/services/matching/gathering.parse.test.ts
 */
import { CURRENT_USER } from '@/data/mock';

import { parseGatheringAsk } from './gathering';

/** Wednesday 19 Aug 2026, 3pm local — a mid-week anchor for relative dates. */
const NOW = new Date(2026, 7, 19, 15, 0, 0);

function ymd(iso: string | null): string {
  if (!iso) throw new Error('missing startsAt');
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hour(iso: string | null): number {
  if (!iso) throw new Error('missing startsAt');
  return new Date(iso).getHours();
}

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}

const viewer = CURRENT_USER;

{
  const g = parseGatheringAsk('Coffee next Friday with 10 climate people near me', viewer, NOW);
  check('next Friday is 28 Aug 2026 (next week, not this Friday)', ymd(g.startsAt) === '2026-08-28', ymd(g.startsAt));
  check('10 people → size 10', g.size === 10, String(g.size));
  check('near me → viewer city', /san francisco/i.test(g.city), g.city);
  check('coffee vibe hour ~10', hour(g.startsAt) === 10, String(hour(g.startsAt)));
  check('whenLabel mentions Next Friday', /next friday/i.test(g.whenLabel), g.whenLabel);
}

{
  const g = parseGatheringAsk('Dinner this Friday for 6 founders', viewer, NOW);
  check('this Friday is 21 Aug 2026', ymd(g.startsAt) === '2026-08-21', ymd(g.startsAt));
  check('for 6 → size 6', g.size === 6, String(g.size));
  check('founders role', g.roles.includes('founders'), g.roles.join(','));
}

{
  const g = parseGatheringAsk('Party of 10 next Friday 7pm', viewer, NOW);
  check('party of 10 → size 10', g.size === 10, String(g.size));
  check('7pm → hour 19', hour(g.startsAt) === 19, String(hour(g.startsAt)));
  check('next Friday still 28 Aug', ymd(g.startsAt) === '2026-08-28', ymd(g.startsAt));
}

{
  const g = parseGatheringAsk('Table for 10 tomorrow', viewer, NOW);
  check('table for 10 → size 10', g.size === 10, String(g.size));
  check('tomorrow is 20 Aug', ymd(g.startsAt) === '2026-08-20', ymd(g.startsAt));
}

{
  const g = parseGatheringAsk('in 3 days coffee with 5 engineers', viewer, NOW);
  check('in 3 days is 22 Aug', ymd(g.startsAt) === '2026-08-22', ymd(g.startsAt));
  check('5 engineers → size 5', g.size === 5, String(g.size));
}

{
  const g = parseGatheringAsk('a dozen people Saturday', viewer, NOW);
  check('a dozen → size 12', g.size === 12, String(g.size));
  check('Saturday from Wed is 22 Aug', ymd(g.startsAt) === '2026-08-22', ymd(g.startsAt));
}

{
  const g = parseGatheringAsk('Small dinner Thursday with 4 fintech founders in SF', viewer, NOW);
  check('named 4 beats "small"', g.size === 4, String(g.size));
  check('Thursday is 20 Aug', ymd(g.startsAt) === '2026-08-20', ymd(g.startsAt));
  check('in SF', /^sf$/i.test(g.city) || /san francisco/i.test(g.city), g.city);
}

{
  const g = parseGatheringAsk('Small dinner with 10 people next Friday', viewer, NOW);
  check('"small" does not override 10 people', g.size === 10, String(g.size));
}

{
  const g = parseGatheringAsk('Drinks next week on Friday', viewer, NOW);
  check('next week on Friday is next Friday 28 Aug', ymd(g.startsAt) === '2026-08-28', ymd(g.startsAt));
}

const dateCases: [string, string, number, number][] = [
  ['Coffee Wednesday', '2026-08-26', 10, 0],
  ['Dinner Wednesday', '2026-08-19', 19, 0],
  ['Coffee this weekend', '2026-08-22', 10, 0],
  ['Coffee next weekend', '2026-08-29', 10, 0],
  ['Lunch tomorrow 12am', '2026-08-20', 0, 0],
  ['Lunch tomorrow 12pm', '2026-08-20', 12, 0],
  ['Dinner tomorrow 7:30pm', '2026-08-20', 19, 30],
  ['Lunch next week 2026-09-02', '2026-09-02', 12, 0],
  ['Lunch tomorrow September 3', '2026-09-03', 12, 0],
  ['Lunch tomorrow 2026-99-99', '2026-08-20', 12, 0],
];

for (const [ask, date, expectedHour, minute] of dateCases) {
  const { startsAt } = parseGatheringAsk(ask, viewer, NOW);
  if (!startsAt) throw new Error(`Missing start time for ${ask}`);
  const time = new Date(startsAt);
  check(ask, ymd(startsAt) === date && time.getHours() === expectedHour && time.getMinutes() === minute, startsAt);
}

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall gathering parse checks passed');
