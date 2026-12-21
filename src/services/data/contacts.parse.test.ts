/**
 * LinkedIn import: both export shapes, identity, and who is already on Sidebarr.
 *
 *   npx tsx src/services/data/contacts.parse.test.ts
 */
import {
  contactIdentity,
  dedupeContacts,
  inviteMessage,
  parseLinkedInCsv,
  partitionImported,
  type ConnectionEdge,
  type ImportedContact,
  type ProfileLink,
} from './contacts-import';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const official = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Ada,Lovelace,https://www.linkedin.com/in/Ada/,ada@example.com,Analytical,Engineer,18 Jul 2024
Grace,Hopper,,,Navy,Rear Admiral,1 Jan 2020
`;

const simple = `Name,Headline,Connected on,Profile URL
"Ada Lovelace","Engineer","November 30, 2026","https://www.linkedin.com/in/ada/"
"Grace Hopper","Rear Admiral","January 1, 2020","https://www.linkedin.com/in/grace/"
"Grace Hopper","Rear Admiral","January 1, 2020","https://www.linkedin.com/in/grace/"
`;

const parsedOfficial = parseLinkedInCsv(official);
check('official export keeps the preamble from being the header', parsedOfficial.length === 2);
check('official names join first and last', parsedOfficial[0]?.name === 'Ada Lovelace');
check('slug identity is lowercase', parsedOfficial[0]?.identity === 'in:ada');
check('company and email survive', parsedOfficial[0]?.company === 'Analytical' && parsedOfficial[0]?.email === 'ada@example.com');
check('connected on becomes an ISO date', parsedOfficial[1]?.connectedOn === new Date(Date.parse('1 Jan 2020')).toISOString().slice(0, 10));

const parsedSimple = parseLinkedInCsv(simple);
check('simple export parses', parsedSimple.length === 2);
check('duplicate profile urls collapse', parsedSimple.filter((c) => c.identity === 'in:grace').length === 1);
check('headline becomes the position', parsedSimple[0]?.position === 'Engineer');
check('a long date parses', parsedSimple[0]?.connectedOn === new Date(Date.parse('November 30, 2026')).toISOString().slice(0, 10));

check(
  'a person with no profile link falls back to email',
  contactIdentity({ name: 'Ada', email: 'Ada@Example.com' }) === 'email:ada@example.com',
);
check('dedupe keeps the later copy', dedupeContacts([
  { ...parsedSimple[0]!, position: 'Old' },
  { ...parsedSimple[0]!, position: 'New' },
]).length === 1 && dedupeContacts([
  { ...parsedSimple[0]!, position: 'Old' },
  { ...parsedSimple[0]!, position: 'New' },
])[0]?.position === 'New');

const me = 'me';
const profiles: ProfileLink[] = [
  { id: 'ada', name: 'Ada', linkedinUrl: 'https://www.linkedin.com/in/ADA' },
  { id: me, name: 'Me', linkedinUrl: 'https://www.linkedin.com/in/me' },
];
const edges: ConnectionEdge[] = [
  { id: 'edge-1', requesterId: me, addresseeId: 'ada', status: 'pending' },
];
const contacts: ImportedContact[] = [
  ...parsedSimple,
  { name: 'Me', identity: 'in:me', profileUrl: 'https://www.linkedin.com/in/me' },
  { name: 'Off App', identity: 'in:off', profileUrl: 'https://www.linkedin.com/in/off' },
];
const parts = partitionImported(contacts, profiles, edges, me);
check('a matching slug is on Sidebarr', parts.onSidebarr.some((c) => c.identity === 'in:ada' && c.match?.status === 'pending'));
check('your own profile is not a match', parts.onSidebarr.every((c) => c.match?.profileId !== me) && parts.notHere.some((c) => c.identity === 'in:me'));
check('everyone else stays off Sidebarr', parts.notHere.some((c) => c.identity === 'in:off') && parts.notHere.some((c) => c.identity === 'in:grace'));
check(
  'a single invite names them and links the App Store',
  inviteMessage(['Ada Lovelace']) ===
    "Hi Ada — I'm on Sidebarr and would like to connect with you there.\nDownload Sidebarr: https://apps.apple.com/app/sidebarr/id6829309201",
);
check(
  'a group invite does not list everyone and still links the App Store',
  inviteMessage(['Ada Lovelace', 'Grace Hopper']) ===
    "I'm on Sidebarr and would like to connect with you there.\nDownload Sidebarr: https://apps.apple.com/app/sidebarr/id6829309201",
);
check(
  'an invite code is added after the App Store link',
  inviteMessage([], 'K7M2QXPB') ===
    `${inviteMessage([])}\nThen open People, tap Find someone, and enter my invite code: K7M2-QXPB`,
);
check(
  'an Android invite links both stores',
  inviteMessage(['Ada Lovelace'], null, true) ===
    "Hi Ada — I'm on Sidebarr and would like to connect with you there.\nDownload Sidebarr:\niPhone: https://apps.apple.com/app/sidebarr/id6829309201\nAndroid: https://play.google.com/store/apps/details?id=com.puravidasoftware.sidebarr",
);
check('an empty file is rejected', parseLinkedInCsv('Notes:\nHello\n').length === 0);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\ncontacts parse ok');
