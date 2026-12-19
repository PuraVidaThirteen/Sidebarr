/**
 * Personal invite codes: what people type and what we accept.
 *
 *   npx tsx src/utils/invite-code.test.ts
 */
import { parseInviteCode, showInviteCode } from './invite-code';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

check('a shown code is accepted', parseInviteCode(showInviteCode('K7M2QXPB')) === 'K7M2QXPB');
check('lower case and spaces are accepted', parseInviteCode(' k7m2 qxpb ') === 'K7M2QXPB');
check('a short code is not', parseInviteCode('K7M2') === null);
check('letters we never use are not', parseInviteCode('K7M2-QXPO') === null && parseInviteCode('K7M2-QXP1') === null);
check('a name is not', parseInviteCode('Adam Myers') === null);
check('an email is not', parseInviteCode('ab@cd.com') === null);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\ninvite code ok');
