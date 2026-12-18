/**
 * Which connection state wins between two people.
 *
 *   npx tsx src/utils/connection-status.test.ts
 */
import { currentEdges, type ConnectionEdge } from './connection-status';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`FAIL  ${name}`);
}

const edge = (id: string, from: string, to: string, status: ConnectionEdge['status']): ConnectionEdge => ({
  id,
  requester_id: from,
  addressee_id: to,
  status,
});
const status = (...edges: ConnectionEdge[]) => currentEdges('me', edges).get('them')?.status;

check('no edge means not connected', status() === undefined);
check('accepted request I sent', status(edge('1', 'me', 'them', 'accepted')) === 'connected');
check('accepted request they sent', status(edge('1', 'them', 'me', 'accepted')) === 'connected');
check('my open request is pending', status(edge('1', 'me', 'them', 'pending')) === 'pending');
check('their open request is incoming', status(edge('1', 'them', 'me', 'pending')) === 'incoming');
check('declined is closed', status(edge('1', 'me', 'them', 'declined')) === undefined);

const accepted = edge('1', 'them', 'me', 'accepted');
const repeat = edge('2', 'me', 'them', 'pending');
check('a repeat request does not hide a connection', status(accepted, repeat) === 'connected');
check('order does not matter', status(repeat, accepted) === 'connected');
check('one entry per person', currentEdges('me', [accepted, repeat]).size === 1);
check('their request beats mine', currentEdges('me', [repeat, edge('3', 'them', 'me', 'pending')]).get('them')?.edge.id === '3');
check('other people stay separate', currentEdges('me', [accepted, edge('4', 'me', 'sam', 'pending')]).size === 2);
check('edges between others are ignored', currentEdges('me', [edge('5', 'a', 'b', 'accepted')]).size === 0);

if (failed > 0) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall passed');
