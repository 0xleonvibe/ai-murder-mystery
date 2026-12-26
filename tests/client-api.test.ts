// lib/client/api.ts: what is sent, and what the player is told when it does not work.
// Run: node --experimental-strip-types tests/client-api.test.ts

import { latest, pass } from './client-browser.ts';

import type { AskEvent } from '@/types/case';

import { createRoom, findRoom, joinRoom, listCases, playAgain, sendMove, sendQuestion, serverNow, type Reply } from '../lib/client/api.ts';
import { check, finish } from './support/check.ts';

const problem = (reply: Reply<unknown>) => (reply.ok ? 'ok' : `${reply.error.code} ${reply.error.message}`);

console.log('requests');
{
  const created = createRoom({ mode: 'detective', caseId: 'mini-case', name: '沈砚' });
  check('a detective room is asked for with exactly three fields', JSON.stringify(latest('/api/room').body) === '{"mode":"detective","caseId":"mini-case","hostName":"沈砚"}');
  await latest('/api/room').answer({ roomId: 'r1', code: 'ABCDE' });
  check('the seat comes back', JSON.stringify(await created) === '{"ok":true,"data":{"roomId":"r1","code":"ABCDE"}}');

  void createRoom({ mode: 'classic', caseId: 'mini-case', name: '', classic: { flowId: 'quick', autoAdvance: true } });
  check('a classic room is asked for in the same way, with its options', JSON.stringify(latest('/api/room').body) === '{"mode":"classic","caseId":"mini-case","hostName":"","flowId":"quick","autoAdvance":true}');

  void joinRoom('r1', '顾平');
  check('joining sends the name', JSON.stringify(latest('/api/room/r1/join').body) === '{"name":"顾平"}');
  void playAgain('r1', true);
  check('one more game is asked for in the old room', JSON.stringify(latest('/api/room/r1/again').body) === '{"follow":true}');
  void sendMove('r1', 'vote', { accusedCharacterId: 'ch_a' });
  check('a move in a classic room goes to an address of its own', JSON.stringify(latest('/api/room/r1/vote').body) === '{"accusedCharacterId":"ch_a"}');
  void findRoom(' ab/de ');
  check('a room code is tidied up', latest('/AB%2FDE').path === '/api/room/resolve/AB%2FDE');

  const ranks = async (...cards: object[]) => {
    const reply = listCases();
    await latest('/api/cases').answer(cards);
    const cases = await reply;
    return cases.ok && cases.data.map(({ bestRank }) => bestRank ?? '-').join();
  };
  check('the cases come with the best rank', await ranks({ id: 'storm', bestRank: 'B' }, { id: 'tang' }) === 'B,-');
  check('which is not forgotten together with the room', await ranks({ id: 'storm' }, { id: 'tang', bestRank: 'C' }) === 'B,C');
}

console.log('problems');
{
  const refused = async (body: unknown, status: number) => {
    const reply = listCases();
    await latest('/api/cases').answer(body, status);
    return problem(await reply);
  };
  check('the words of the server are used', await refused({ code: 'host_only', error: '这一步由房主决定。' }, 403) === 'host_only 这一步由房主决定。');
  check('English is not shown', await refused({ error: 'Room not found' }, 404) === 'not_found 找不到这个房间。房间码可能输错了，或者房间已经过期。');
  check('neither is a page of HTML', (await refused('<html>', 500)).startsWith('internal 服务器'));
  check('an old 403 means no seat', (await refused({ error: 'Not a member of this room' }, 403)).startsWith('unauthenticated 你还没有加入'));
  check('a restarting server is no refusal', (await refused('Bad gateway', 502)).startsWith('network '));
  check('an unknown refusal still says something', await refused({ error: 'nope' }, 418) === 'bad_request 现在不能这么做。');
  check('what is wrong with an imported scenario is told', (await refused({ error: '这个剧本有 1 处要改', code: 'unsolvable', issues: [{ message: 'locations：一条线索都没有，破不了案' }] }, 422)).endsWith('这个剧本有 1 处要改；locations：一条线索都没有，破不了案'));

  const offline = listCases();
  await latest('/api/cases').lose();
  check('no connection', problem(await offline) === 'network 网络不通。连上之后再试一次。');

  let slow: Reply<unknown> | undefined;
  void listCases().then(reply => { slow = reply; });
  await pass(14_900);
  check('a slow server gets 15 seconds', slow === undefined);
  await pass(200);
  check('and is given up then', slow !== undefined && problem(slow).startsWith('network') && latest('/api/cases').aborted());
}

console.log('the clock of the server');
{
  const ahead = async (date?: string) => {
    const reply = listCases();
    await latest('/api/cases').answer([], 200, date ? { date } : {});
    await reply;
    return serverNow() - Date.now();
  };
  check('unknown at first', await ahead() === 0);
  check('it is read from any answer', Math.abs(await ahead(new Date(Date.now() + 180_000).toUTCString()) - 180_000) <= 500);
  check('an answer that does not tell the time changes nothing', Math.abs(await ahead() - 180_000) <= 500 && Math.abs(await ahead('soon') - 180_000) <= 500);
  check('nor does time that passes', Math.abs(await pass(5000).then(() => ahead()) - 180_000) <= 500);
}

console.log('free questions');
{
  const question = { requestId: 'q'.repeat(20), characterId: 'ch_a', text: '你在哪里？' };
  const start = () => {
    const events: AskEvent[] = [];
    const reply = sendQuestion('r1', question, event => { events.push(event); });
    return { events, reply, stream: latest('/case/ask').stream() };
  };
  const line = (event: object) => `data: ${JSON.stringify(event)}\n\n: .\n\n`;
  const done = { type: 'done', entry: { id: 't1' }, view: { rev: 2 } };

  const whole = start();
  const bytes = new TextEncoder().encode(line({ type: 'delta', text: '昨夜我在书房。' }));
  // Cuts through the middle of a character and of a line.
  await whole.stream.write(': .\n\n');
  await whole.stream.write(bytes.slice(0, 33));
  await whole.stream.write(bytes.slice(33));
  await whole.stream.write(line(done));
  await whole.stream.end();
  check('answers arrive in one piece', (await whole.reply).ok && whole.events.map(event => (event.type === 'delta' ? event.text : event.type)).join() === '昨夜我在书房。,done');

  const failed = start();
  await failed.stream.write(line({ type: 'error', message: '你们还没打过照面。' }));
  check('an error is a reply, not an event', problem(await failed.reply) === 'internal 你们还没打过照面。' && failed.events.length === 0);

  const cut = start();
  await cut.stream.write(line({ type: 'delta', text: '昨夜' }));
  await cut.stream.lose();
  check('a broken stream is a network problem', problem(await cut.reply).startsWith('network'));

  const unfinished = start();
  await unfinished.stream.end();
  check('so is one that ends without an answer', problem(await unfinished.reply).startsWith('network'));

  const silent = start();
  await pass(9000);
  await silent.stream.write(': .\n\n');
  await pass(9000);
  check('any sign of life counts', !latest('/case/ask').aborted());
  await pass(1100);
  check('ten seconds of silence do not', problem(await silent.reply).startsWith('network') && latest('/case/ask').aborted());

  const throwing = sendQuestion('r1', question, () => { throw new Error('bug in a screen'); }).catch((error: Error) => error.message);
  await latest('/case/ask').stream().write(line(done));
  check('a mistake in a screen is not taken for the network', await throwing === 'bug in a screen');
}

finish();
