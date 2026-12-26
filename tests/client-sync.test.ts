// lib/client/room-sync.ts: when the state is fetched, and how a broken connection heals.
// Run: node --experimental-strip-types tests/client-sync.test.ts

import { FakeEventSource, beacons, browserWindow, latest, pass, requests, sentTo, show } from './client-browser.ts';

import type { CaseView } from '@/types/case';

import { onReconnect } from '../lib/client/reconnect.ts';
import { syncRoom } from '../lib/client/room-sync.ts';
import { check, finish } from './support/check.ts';

const at = (rev: number) => ({ rev }) as CaseView;
const pulls = () => sentTo('/state').length;
const streams = () => FakeEventSource.all.length;

/** One room from here on. `known` is the newest revision the page has seen. */
function open(tells?: (event: object) => boolean) {
  requests.length = 0;
  FakeEventSource.all.length = 0;
  const seen = { known: -1, connection: [] as string[] };
  const sync = syncRoom<CaseView>('r1', {
    rev: () => seen.known,
    onView: view => { seen.known = view.rev; },
    onEvent: tells,
    onConnection: connection => { seen.connection.push(connection); },
  });
  return { ...sync, seen };
}

/** …and past the start: the stream is open and revision 1 on screen. */
async function openReady(tells?: (event: object) => boolean) {
  const room = open(tells);
  FakeEventSource.current.onopen?.();
  await latest('/state').answer(at(1));
  await latest('/state').answer(at(1));
  requests.length = 0;
  return room;
}

console.log('start');
{
  const room = open();
  check('stream and state at once', FakeEventSource.current.url.startsWith('/api/room/r1/events?stream=') && pulls() === 1);
  FakeEventSource.current.onopen?.();
  FakeEventSource.current.say({ type: 'room_state' });
  await pass(200);
  check('never two requests at a time', pulls() === 1);
  await latest('/state').answer(at(1));
  check('what happened before the stream was open is fetched afterwards', pulls() === 2);
  await latest('/state').answer(at(1));
  await pass(1000);
  check('then it is quiet', pulls() === 2 && room.seen.connection.every(connection => connection === 'ready'));
  room.close();
}

console.log('changes');
{
  const room = await openReady();
  FakeEventSource.current.say({ type: 'case_changed', rev: 2 });
  FakeEventSource.current.say({ type: 'case_changed', rev: 3 });
  await pass(200);
  check('several announcements, one request', pulls() === 1);
  FakeEventSource.current.say({ type: 'case_changed', rev: 4 });
  await latest('/state').answer(at(3));
  check('a change during a request is not missed', pulls() === 2);
  await latest('/state').answer(at(4));

  FakeEventSource.current.say({ type: 'ping', rev: 4 });
  FakeEventSource.current.say({ type: 'case_changed', rev: 3 });
  FakeEventSource.current.say({ type: 'presence', publicId: 'p2', connected: true });
  await pass(200);
  check('nothing new, no request', pulls() === 2);
  FakeEventSource.current.say({ type: 'ping', rev: 6 });
  await pass(200);
  check('a ping can bring news', pulls() === 3);
  await latest('/state').answer(at(6));

  FakeEventSource.current.say({ type: 'case_changed', rev: 7 });
  room.seen.known = 7;
  await pass(200);
  check('the reply to an own action makes the request unnecessary', pulls() === 3);
  room.close();
}

console.log('classic rooms');
{
  // Their events say what has happened, but not how far the room has come by it.
  const room = await openReady(event => 'type' in event && event.type === 'vote_update');
  FakeEventSource.current.say({ type: 'npc_chunk', text: '…' });
  await pass(200);
  check('what comes along whole is not fetched', pulls() === 0);
  FakeEventSource.current.say({ type: 'vote_update', voteCount: 1 });
  FakeEventSource.current.say({ type: 'vote_update', voteCount: 2 });
  await pass(200);
  check('anything else is, once', pulls() === 1);
  FakeEventSource.current.say({ type: 'vote_update', voteCount: 3 });
  await latest('/state').answer(at(3));
  check('and once more if it goes on meanwhile', pulls() === 2);
  await latest('/state').answer(at(4));
  FakeEventSource.current.say({ type: 'ping', rev: 5 });
  await pass(200);
  check('a ping can bring news here as well', pulls() === 3);
  room.close();
}

console.log('asking for the state');
{
  const room = await openReady();
  const told: string[] = [];
  const ask = (name: string) => void room.refresh().then(() => told.push(name));
  ask('first');
  ask('second');
  await latest('/state').answer(at(1));
  check('a state that may have been read before does not count', told.join() === 'first' && pulls() === 2, told.join());
  await latest('/state').answer(at(2));
  check('the next one does', told.join() === 'first,second' && pulls() === 2, told.join());

  ask('third');
  const hanging = latest('/state');
  show(false);
  show(true);
  await pass(400);
  check('a request that hangs is given up', hanging.aborted() && told.length === 2);
  check('and nobody hears of that', room.seen.connection.every(connection => connection === 'ready'), room.seen.connection.join());
  await latest('/state').answer(at(3));
  check('whoever waited for it gets the answer to the next one', told.at(-1) === 'third');

  ask('fourth');
  ask('fifth');
  await latest('/state').lose();
  check('without a connection nobody waits for long', told.at(-1) === 'fourth' && room.seen.connection.at(-1) === 'reconnecting');
  await latest('/state').lose();
  check('and nobody is forgotten', told.at(-1) === 'fifth');
  ask('sixth');
  room.close();
  await pass(0);
  ask('seventh');
  await pass(0);
  check('nor after the room is closed', told.slice(-2).join() === 'sixth,seventh', told.join());
}

console.log('trouble');
{
  const room = await openReady();
  const waits: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    const before = streams();
    FakeEventSource.current.onerror?.();
    check(`stream ${i + 1} is closed`, FakeEventSource.current.closed);
    let waited = 0;
    while (streams() === before && waited < 20_000) { await pass(500); waited += 500; }
    waits.push(waited);
    await latest('/state').answer(at(1));
  }
  check('longer pauses each time', waits.join() === '1000,2000,4000,8000,8000', waits.join());
  check('a broken stream alone is not shown: the state still arrives', room.seen.connection.every(connection => connection === 'ready'));

  FakeEventSource.current.onopen?.();
  FakeEventSource.current.say({ type: 'room_state' });
  await pass(200);
  await latest('/state').lose();
  check('no answer: reconnecting', room.seen.connection.at(-1) === 'reconnecting');
  await pass(1100);
  await latest('/state').answer(at(1));
  check('back after a second', room.seen.connection.at(-1) === 'ready');
  room.close();
}
{
  const room = await openReady();
  await pass(30_000);
  FakeEventSource.current.say({ type: 'ping', rev: 1 });
  await pass(44_000);
  check('a ping proves the stream alive', streams() === 1);
  await pass(1100);
  check('45 silent seconds do not', streams() === 2 && FakeEventSource.all[0].closed && pulls() === 1);
  await latest('/state').answer(at(1));

  FakeEventSource.current.say({ type: 'case_changed', rev: 2 });
  await pass(200);
  const hanging = latest('/state');
  show(false);
  await pass(600_000);
  check('nothing happens behind a locked screen', streams() === 2 && FakeEventSource.current.closed && pulls() === 2);
  show(true);
  await pass(200);
  check('waking up takes a breath', streams() === 2);
  await pass(200);
  check('then everything is started again', streams() === 3 && hanging.aborted() && !latest('/state').aborted());
  await latest('/state').answer(at(2));
  browserWindow.dispatchEvent(new Event('online'));
  check('a network that returns is used at once', streams() === 4);
  room.close();
}

console.log('who is there');
{
  const nameOf = ({ url }: FakeEventSource) => new URLSearchParams(url.split('?')[1]).get('stream')!;
  const room = await openReady();
  const first = FakeEventSource.current;
  first.say({ type: 'ping', rev: 1 });
  check('a ping is answered in the name of its stream', JSON.stringify(latest('/events').body) === JSON.stringify({ stream: nameOf(first), here: true }));

  beacons.length = 0;
  show(false);
  check('a page that is put away says so and hangs up', first.closed && JSON.stringify(beacons) === JSON.stringify([{ path: '/api/room/r1/events', body: { stream: nameOf(first), here: false } }]));
  browserWindow.dispatchEvent(new Event('pagehide'));
  browserWindow.dispatchEvent(new Event('online'));
  await pass(60_000);
  check('once, and nobody is there before it is looked at again', beacons.length === 1 && streams() === 1);
  show(true);
  await pass(400);
  check('then under another name', streams() === 2 && nameOf(FakeEventSource.current) !== nameOf(first));

  browserWindow.dispatchEvent(new Event('pagehide'));
  check('a page that is closed says so as well', beacons.length === 2 && FakeEventSource.current.closed);
  browserWindow.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  await pass(400);
  check('and is back when the browser brings it back', streams() === 3 && !FakeEventSource.current.closed);
  room.close();
  browserWindow.dispatchEvent(new Event('pagehide'));
  check('nobody says anything for a room that was left', beacons.length === 2);
}
{
  show(false);
  const room = open();
  check('a page that is loaded out of sight fetches the room, but is nobody', pulls() === 1 && streams() === 0);
  await latest('/state').lose();
  await pass(60_000);
  check('and does not go on trying', pulls() === 1);
  show(true);
  await pass(400);
  check('until it is looked at', pulls() === 2 && streams() === 1);
  room.close();
}

console.log('word that the server is back');
{
  const room = await openReady();
  let told = 0;
  const stop = onReconnect(() => { told += 1; });
  FakeEventSource.current.say({ type: 'room_state' });
  show(false);
  show(true);
  await pass(400);
  await latest('/state').answer(at(2));
  check('nothing was broken, nothing is said', told === 0);
  FakeEventSource.current.onerror?.();
  await pass(1100);
  await latest('/state').lose();
  await pass(2100);
  check('nor before the server answers', told === 0);
  await latest('/state').answer(at(2));
  await pass(200);
  FakeEventSource.current.say({ type: 'ping', rev: 3 });
  await pass(200);
  await latest('/state').answer(at(3));
  check('then it is, once', told === 1, String(told));
  browserWindow.dispatchEvent(new Event('online'));
  check('and when the network of this device is back', told === 2);
  stop();
  browserWindow.dispatchEvent(new Event('online'));
  check('whoever does not want to know is not told', told === 2);
  room.close();
}

console.log('the end');
{
  const room = open();
  await latest('/state').answer({ code: 'unauthenticated', error: '你已经不在这个房间里了。' }, 401);
  check('no seat: signed out', room.seen.connection.join() === 'signed_out' && FakeEventSource.current.closed);
  show(true);
  await pass(60_000);
  check('and no further attempts', streams() === 1 && pulls() === 1);

  const lost = open();
  await latest('/state').answer({ code: 'not_found', error: '房间不存在，可能已经过期。' }, 404);
  check('no room: gone', lost.seen.connection.join() === 'gone');

  const changed = open();
  await latest('/state').answer({ code: 'outdated', error: '这个案子后来改过，这一局接不上了。重新开一间吧。' }, 404);
  await pass(60_000);
  check('another case: outdated', changed.seen.connection.join() === 'outdated' && pulls() === 1);

  const left = open();
  const late = latest('/state');
  left.close();
  await late.answer(at(9));
  check('a reply after leaving is ignored', left.seen.known === -1 && left.seen.connection.length === 0);
  await pass(60_000);
  check('leaving stops all timers', streams() === 1 && pulls() === 1);
}

finish();
