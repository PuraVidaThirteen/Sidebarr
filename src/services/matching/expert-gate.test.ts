/**
 * Gate checks for expert sessions.
 *
 *   npx tsx src/services/matching/expert-gate.test.ts
 */
import { CURRENT_USER } from '@/data/mock';

import {
  ANSWERS_TO_OPEN_SESSIONS,
  profileCoversSubject,
  rankProblems,
  sessionGate,
} from './expert-gate';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const closed = sessionGate(1, ANSWERS_TO_OPEN_SESSIONS - 1);
check('one short of three answers stays closed', !closed.open && closed.remaining === 1);
check('no expert stays closed even with answers', !sessionGate(0, 5).open);
check('expert plus three answers opens', sessionGate(2, 3).open && sessionGate(2, 4).open);

check('demo profile covers AI / ML', profileCoversSubject(CURRENT_USER, 'AI / ML'));
check('demo profile does not cover Web3', !profileCoversSubject(CURRENT_USER, 'Web3'));
check('expertise covers a subject the interests do not', profileCoversSubject({ expertise: ['Web3'] }, 'Web3'));

const ranked = rankProblems(
  [
    { id: 'old', authorId: 'x', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'new', authorId: 'x', createdAt: '2026-06-01T00:00:00.000Z' },
    { id: 'known', authorId: 'me', createdAt: '2026-02-01T00:00:00.000Z' },
  ],
  ['me'],
  new Map([
    ['old', ['a', 'b']],
    ['new', ['a']],
    ['known', ['a']],
  ]),
);
check(
  'known author outranks a newer outside problem',
  ranked.map((p) => p.id).join(',') === 'known,old,new',
);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nexpert gate ok');
