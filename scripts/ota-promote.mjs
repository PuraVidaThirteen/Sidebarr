// Promotes the latest TestFlight OTA to production.
// eas-cli's republish needs --group when it can't prompt, so look the group up first.
// Extra arguments go to `eas update:republish`, e.g. --message "...".
import { execFileSync } from 'node:child_process';

const run = (args, opts = {}) => execFileSync('npx', ['eas-cli', ...args], { encoding: 'utf8', ...opts });

const list = JSON.parse(
  run(['update:list', '--branch', 'testflight', '--limit', '1', '--json', '--non-interactive'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  }),
);
const latest = list.currentPage?.[0];
if (!latest?.group) {
  console.error('No update found on the testflight branch.');
  process.exit(1);
}

console.log(`Promoting ${latest.group} to production: ${latest.message}`);
run(
  ['update:republish', '--group', latest.group, '--destination-channel', 'production', '--non-interactive', ...process.argv.slice(2)],
  { stdio: 'inherit' },
);
