/**
 * Profile outline: experience chapters, expertise labels, LinkedIn links.
 *
 *   npx tsx src/services/profile/outline.test.ts
 */
import {
  draftsFromExperience,
  experienceSpan,
  normalizeExperience,
  normalizeExpertise,
  linkedinSlug,
  normalizeLinkedinUrl,
  parseExperienceDrafts,
  type ExperienceDraft,
} from './outline';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const now = new Date('2026-11-01T00:00:00.000Z');

check('empty expertise stays empty', normalizeExpertise([]).length === 0);
check('unknown expertise is dropped', normalizeExpertise(['Not a subject', 'Product']).join(',') === 'Product');
check('expertise keeps the first six', normalizeExpertise([
  'AI / ML', 'Fintech', 'Design', 'Founders', 'Product', 'Growth', 'Web3',
]).length === 6 && !normalizeExpertise([
  'AI / ML', 'Fintech', 'Design', 'Founders', 'Product', 'Growth', 'Web3',
]).includes('Web3'));

check('blank LinkedIn is allowed', normalizeLinkedinUrl('  ').url === null && normalizeLinkedinUrl('').error === null);
check(
  'a profile link is normalized',
  normalizeLinkedinUrl('linkedin.com/in/ada?trk=public') .url === 'https://www.linkedin.com/in/ada',
);
check('a company page is rejected', normalizeLinkedinUrl('https://www.linkedin.com/company/sidebarr').error !== null);
check('a profile slug ignores case and tracking', linkedinSlug('HTTPS://www.LinkedIn.com/in/Ada/?trk=1') === 'ada');
check('a company page has no profile slug', linkedinSlug('https://www.linkedin.com/company/sidebarr') === null);

const current: ExperienceDraft = {
  id: 'a',
  role: 'Founder',
  organization: 'Studio North',
  startYear: '2022',
  endYear: '',
  current: true,
  summary: 'Building the product.',
};
const earlier: ExperienceDraft = {
  id: 'b',
  role: '  Product Manager ',
  organization: 'Northwind',
  startYear: '2018',
  endYear: '2022',
  current: false,
  summary: 'Shipped the design system.',
};
const parsed = parseExperienceDrafts([earlier, current, { ...current, id: 'blank', role: '', organization: '', startYear: '', endYear: '', summary: '' }], now);
check('current role sorts ahead of an earlier one', parsed.entries.map((e) => e.id).join(',') === 'a,b');
check('role text is trimmed', parsed.entries[1]?.role === 'Product Manager');
check('span labels a current role', experienceSpan(parsed.entries[0]!) === '2022–Present');
check('a half-filled role is rejected', parseExperienceDrafts([{ ...current, organization: '' }], now).error !== null);
check('an end year before the start is rejected', parseExperienceDrafts([{ ...earlier, endYear: '2016' }], now).error !== null);

const stored = normalizeExperience([
  { id: 'ok', role: 'Engineer', organization: 'Vector', startYear: 2019, endYear: 2021, summary: 'Infra.' },
  { role: 'Nope' },
  'junk',
]);
check('stored history drops incomplete rows', stored.length === 1 && stored[0]?.organization === 'Vector');
check('drafts round-trip a current role', draftsFromExperience(parsed.entries)[0]?.current === true);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nprofile outline ok');
