/** Run: npx tsx src/services/invite/friends.test.ts */
import { inviteUrl, searchFriends, toFriends, typedMethod } from './friends';

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}`);
  if (!ok) failed += 1;
}

check('a phone number is recognised', typedMethod(' (415) 555-0132 ')?.kind === 'phone');
check('an international number is recognised', typedMethod('+506 8888 1234')?.kind === 'phone');
check('an email is recognised', typedMethod('ada@example.com')?.kind === 'email');
check('a name is neither', typedMethod('Ada Lovelace') === null);
check('a few digits are not a number yet', typedMethod('415') === null);
check('a half-typed email is not ready', typedMethod('ada@exam') === null);

const friends = toFriends([
  { id: '1', fullName: 'José Núñez', phones: [{ number: '+1 (415) 555-0132', label: 'mobile' }, { number: '+14155550132' }] },
  { id: '2', fullName: 'Ada Lovelace', emails: [{ address: 'ada@example.com' }, { address: 'ADA@example.com' }], phones: [{ number: '555 0100' }] },
  { id: '3', fullName: 'No Way To Reach', phones: [], emails: null },
  { id: '4', fullName: null, phones: [{ number: '555 0199' }] },
]);
check('unreachable contacts are left out', !friends.some((f) => f.id === '3'));
check('repeated numbers and emails collapse', friends.find((f) => f.id === '1')?.methods.length === 1 && friends.find((f) => f.id === '2')?.methods.length === 2);
check('a contact with no name shows its number', friends.find((f) => f.id === '4')?.name === '555 0199');

const ids = (q: string) => searchFriends(friends, q).map((f) => f.id).join();
check('search ignores accents and case', ids('jose nun') === '1');
check('search matches a last name', ids('love') === '2');
check('search matches an email', ids('ada@ex') === '2');
check('search matches digits inside a number', ids('415-555') === '1');
check('search does not match mid-name', ids('ace') === '');
check('an empty search returns everyone', searchFriends(friends, '  ').length === 3);

check('iOS text link', inviteUrl({ kind: 'phone', value: '+1 (415) 555-0132' }, 'Hi & bye', 'ios') === 'sms:+14155550132&body=Hi%20%26%20bye');
check('Android text link', inviteUrl({ kind: 'phone', value: '415 555 0132' }, 'Hi', 'android') === 'sms:4155550132?body=Hi');
check('email link', inviteUrl({ kind: 'email', value: 'ada@example.com' }, 'Hi', 'ios').startsWith('mailto:ada%40example.com?subject=Join%20me%20on%20Sidebarr&body=Hi'));

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\ninvite friends ok');
