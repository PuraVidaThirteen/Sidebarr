/**
 * Quick-connect QR codes: what we write and what we accept.
 *
 *   npx tsx src/utils/connect-code.test.ts
 */
import { connectCodeFor, parseConnectCode } from './connect-code';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

const id = '3f2b8c1e-9d4a-4e7b-8a61-0c5d2e9f7b13';

check('a code round-trips', parseConnectCode(connectCodeFor(id)) === id);
check('surrounding whitespace is ignored', parseConnectCode(` ${connectCodeFor(id)}\n`) === id);
check('a website is not a code', parseConnectCode('https://example.com/person/1') === null);
check('another app link is not a code', parseConnectCode('gather://event/1') === null);
check('extra path is rejected', parseConnectCode(`gather://person/${id}/edit`) === null);
check('filter characters are rejected', parseConnectCode('gather://person/a,b.eq.c') === null);
check('an empty id is rejected', parseConnectCode('gather://person/') === null);

if (failed > 0) process.exit(1);
