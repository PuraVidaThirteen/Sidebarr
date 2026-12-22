import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

function findTests(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return findTests(path);
    return entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

const tests = findTests('src').sort();
const failed = [];

for (const test of tests) {
  console.log(`\n> ${test}`);
  const result = spawnSync('npx', ['tsx', test], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) failed.push(test);
}

if (failed.length > 0) {
  console.error(`\n${failed.length} of ${tests.length} tests failed:`);
  for (const test of failed) console.error(`- ${test}`);
  process.exit(1);
}

console.log(`\nAll ${tests.length} tests passed.`);
