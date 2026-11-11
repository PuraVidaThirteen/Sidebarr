/**
 * Login vs signup routing.
 *
 *   npx tsx src/services/auth/account.test.ts
 */
import {
  authIntent,
  emailAuthError,
  isFirstSignIn,
  isPlaceholderName,
  needsSetup,
  passwordAuthError,
  sessionProvider,
} from './account';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const created = '2026-11-01T16:00:00.000Z';
const sameMoment = '2026-11-01T16:00:05.000Z';
const later = '2026-11-01T18:30:00.000Z';

check('first sign-in when timestamps match', isFirstSignIn(created, sameMoment));
check('returning sign-in when last login is later', !isFirstSignIn(created, later));
check('missing created_at is not a first sign-in', !isFirstSignIn(null, later));

check('new account without onboarded_at needs setup', needsSetup(null, created, sameMoment));
check('finished setup never needs setup again', !needsSetup('2026-11-01T16:05:00.000Z', created, sameMoment));
check('returning account skips setup even if onboarded_at is empty', !needsSetup(null, created, later));

check('signup mode stays signup', authIntent('signup') === 'signup');
check('login mode and anything else stay login', authIntent('login') === 'login' && authIntent(undefined) === 'login');
check(
  'unknown email on log-in points to sign up',
  emailAuthError('Signups not allowed for otp', 'login').includes('Get started'),
);
check('sign-up keeps the provider message', emailAuthError('Rate limit', 'signup') === 'Rate limit');
check(
  'wrong password is rewritten',
  passwordAuthError('Invalid login credentials') === "That email and password didn't match.",
);
check('other password errors stay', passwordAuthError('Email not confirmed') === 'Email not confirmed');

check(
  'latest identity wins over the original GitHub provider',
  sessionProvider('github', [
    { provider: 'github', last_sign_in_at: '2026-09-13T23:16:33.000Z' },
    { provider: 'linkedin_oidc', last_sign_in_at: '2026-11-01T16:55:54.000Z' },
  ]) === 'linkedin',
);
check(
  'apple sign-in is not labeled as the original email provider',
  sessionProvider('email', [
    { provider: 'email', last_sign_in_at: '2026-07-24T22:31:00.000Z' },
    { provider: 'apple', last_sign_in_at: '2026-10-31T23:34:58.000Z' },
  ]) === 'apple',
);
check('email local-part is a placeholder name', isPlaceholderName('timothy.myers', 'timothy.myers@example.com'));
check('a chosen name is kept', !isPlaceholderName('Timothy Myers', 'timothy.myers@example.com'));

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\naccount routing checks passed');
