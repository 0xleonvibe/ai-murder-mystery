// What stands in front of every room: stored revisions and retention, seat cookies, the check of the mode, limits, and
// the validation of request bodies.

import { newRequestId } from './room-setup.ts';

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { format } from 'node:util';

import type { ZodType } from 'zod';

import type { CaseAction, CaseState } from '@/types/case';
import type { Room } from '@/types/game';

import { createCaseState } from '../lib/case-engine/index.ts';
import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { roomMode, seatReply, takeClassicRequest, takeClassicSeat, takeSeat } from '../lib/room/access.ts';
import { claimedSeats, clearAuthCookie, getAuthedPlayerId, signToken, withAuthCookie } from '../lib/room/auth.ts';
import { Refusal, roomNotFound, route } from '../lib/room/errors.ts';
import { RateLimit, clientIp } from '../lib/room/rate-limit.ts';
import {
  advanceRequest, againRequest, askRequest, caseRequest, groupChatRequest, joinRequest, newRoom, parseBody, presentRequest, privateChatRequest, readBody, readText, searchRequest, voteRequest,
} from '../lib/room/requests.ts';
import { createRoom, getRoom, pruneRooms, updateRoom } from '../lib/store/rooms.ts';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

const DAY = 24 * 60 * 60 * 1000;
const scenario = toScenario(miniCase, miniAssets);
const classicRoom = (): Room => createRoom({ scenarioId: scenario.id, hostName: '甲', customScenario: scenario });
/** The refusal that `attempt` ends in. */
function problemOf(attempt: () => unknown): Refusal['problem'] | undefined {
  try {
    attempt();
    return undefined;
  } catch (cause) {
    if (cause instanceof Refusal) return cause.problem;
    throw cause;
  }
}
const detectiveRoom = (): Room => createRoom({ scenarioId: 'mini-case', hostName: '甲', caseState: createCaseState() });

console.log('Storage:');
{
  const room = detectiveRoom();
  check('a detective room knows its mode and its owner', roomMode(room) === 'detective' && room.ownerPlayerId === room.hostPlayerId && room.status === 'lobby');
  check('a room without a mode is a classic one', roomMode(classicRoom()) === 'classic' && classicRoom().caseState === undefined);
  const first = updateRoom(room.id, current => ({ ...current, round: 2 }));
  const second = updateRoom(room.id, current => ({ ...current, round: 3 }));
  check('every change raises the revision by one', first?.rev === 1 && second?.rev === 2 && getRoom(room.id)?.rev === 2);
  check('an aborted change stores nothing and returns the room', updateRoom(room.id, () => null)?.rev === 2 && getRoom(room.id)?.round === 3);
  check('changing an unknown room does nothing', updateRoom('nope', current => current) === undefined);
  const { random } = Math;
  Math.random = () => 0;
  const { code } = detectiveRoom();
  Math.random = random;
  check('nobody can work out the code of a room from random numbers seen elsewhere', code !== 'AAAAA', code);
  const refused = problemOf(() => updateRoom(room.id, () => { throw new Refusal('host_only', '只有房主可以开局。'); }));
  check('a refusal in the middle of a change undoes it and goes on to the caller', refused?.code === 'host_only' && getRoom(room.id)?.rev === 2);

  const older: Partial<CaseState> = createCaseState();
  delete older.proofs;
  updateRoom(room.id, current => ({ ...current, caseState: older as CaseState }));
  check('a game saved by an earlier release gets what has been added since', JSON.stringify(getRoom(room.id)?.caseState?.proofs) === '{}');
  updateRoom(room.id, current => ({ ...current, caseState: { ...createCaseState(), stage: 'act1', unlocked: ['hs_101', 'ev_old'] } }));
  check('one that was begun with an earlier version of the case fits the one of today', getRoom(room.id)?.caseState?.unlocked.join() === 'hs_101,ev_01');

  const done = updateRoom(detectiveRoom().id, current => ({ ...current, status: 'finished' }))!;
  const playing = updateRoom(detectiveRoom().id, current => ({ ...current, status: 'in_progress' }))!;
  const kept = (...rooms: Room[]): string => rooms.map(item => (getRoom(item.id) ? '1' : '0')).join('');
  pruneRooms(Date.now() + 6 * DAY);
  check('after 6 days everything is still there', kept(room, done, playing) === '111');
  pruneRooms(Date.now() + 8 * DAY);
  check('after 8 days finished rooms are gone', kept(room, done, playing) === '101');
  pruneRooms(Date.now() + 59 * DAY);
  check('open rooms are kept for 59 days', kept(room, playing) === '11');
  pruneRooms(Date.now() + 61 * DAY);
  check('and gone after 61', kept(room, playing) === '00');
}

console.log('Seat cookies:');
{
  const cookieFor = (url: string, headers: Record<string, string> = {}): string =>
    withAuthCookie(new Request(url, { headers }), new Response(), 'room-1', 'player-1').headers.get('set-cookie') ?? '';
  const plain = cookieFor('http://192.168.1.20:3000/api/room');
  check('on plain http the cookie is not Secure, or tablets would drop it', !plain.includes('Secure'));
  check('it is out of reach for scripts and lasts 180 days', plain.includes('HttpOnly') && plain.includes('SameSite=Lax') && plain.endsWith(`Max-Age=${180 * 24 * 60 * 60}`));
  check('behind an https proxy it is Secure', cookieFor('http://localhost/', { 'x-forwarded-proto': 'https' }).includes('; Secure') && cookieFor('http://localhost/', { 'x-forwarded-proto': 'https, http' }).includes('; Secure'));
  check('the forwarded protocol wins over the address', !cookieFor('https://localhost/', { 'x-forwarded-proto': 'http' }).includes('Secure'));
  check('without that header the address decides', cookieFor('https://game.example/').includes('; Secure'));

  const from = (cookie: string): Request => new Request('http://localhost/', { headers: { cookie } });
  const good = `mm_auth_room-1=${signToken('room-1', 'player-1')}`;
  check('a signed cookie names its player', getAuthedPlayerId(from(`theme=dark; ${good}`), 'room-1') === 'player-1');
  check('it is worth nothing in another room', getAuthedPlayerId(from(good.replace('room-1', 'room-2')), 'room-2') === null);
  check('a changed player id is refused', getAuthedPlayerId(from(good.replace('player-1', 'player-2')), 'room-1') === null);
  check('broken cookies are ignored', getAuthedPlayerId(from('mm_auth_room-1=%E0%A4%A; =; mm_auth_'), 'room-1') === null);
  const claimed = claimedSeats(from(`other=1; ${good}; mm_auth_room-2=forged.token`));
  check('all seats of a browser are listed in order', JSON.stringify(claimed) === '[{"roomId":"room-1","playerId":"player-1"},{"roomId":"room-2","playerId":null}]');
  const seats = Array.from({ length: 40 }, (_, i) => `mm_auth_room-${i}=${signToken(`room-${i}`, 'player-1')}`).join('; ');
  const [renewed, ...dropped] = withAuthCookie(from(seats), new Response(), 'room-5', 'player-1').headers.getSetCookie();
  check('a browser keeps thirty seats, the oldest are dropped', renewed.startsWith('mm_auth_room-5=player-1.') && dropped.map(cookie => cookie.split('=;')[0]).join() === [0, 1, 2, 3, 4, 6, 7, 8, 9, 10].map(i => `mm_auth_room-${i}`).join());
  const cleared = new Response();
  clearAuthCookie(from(good), cleared, 'room-1');
  check('a dead seat is cleared under the same name and path', /^mm_auth_room-1=; Path=\/;.*Max-Age=0/.test(cleared.headers.get('set-cookie') ?? ''));
}

console.log('The secret:');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-secret-'));
  const auth = pathToFileURL(path.resolve('lib/room/auth.ts')).href;
  const tokenOfAnotherProcess = (): string => execFileSync(process.execPath, [
    ...process.execArgv, '--input-type=module', '--eval', `import { signToken } from ${JSON.stringify(auth)}; process.stdout.write(signToken('room-1', 'player-1'));`,
  ], { encoding: 'utf8', env: { ...process.env, ROOM_AUTH_SECRET: '', DATABASE_PATH: path.join(dir, 'game.db') } });
  const token = tokenOfAnotherProcess();
  check('a server without a secret makes one up', /^player-1\.[\w-]{43}$/.test(token) && token !== signToken('room-1', 'player-1'));
  check('and still has it after a restart', tokenOfAnotherProcess() === token);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('Refusals:');
{
  const answer = async (handle: Parameters<typeof route>[1]): Promise<string> => {
    const response = await route('Test', handle)(new Request('http://localhost/'), { params: Promise.resolve({ id: 'x' }) });
    return `${response.status} ${await response.text()}`;
  };
  check('a refusal becomes an answer with a code and a sentence', await answer(() => { throw new Refusal('host_only', '只有房主可以开局。'); }) === '403 {"code":"host_only","error":"只有房主可以开局。"}');
  check('also when it comes later', await answer(async () => { await Promise.resolve(); throw roomNotFound(); }) === '404 {"code":"not_found","error":"房间不存在，可能已经过期。"}');
  check('one about a scenario lists what is wrong with it', await answer(() => { throw new Refusal('invalid_scenario', '有 1 处要改', [{ message: 'id：不能空着' }]); }) === '400 {"code":"invalid_scenario","error":"有 1 处要改","issues":[{"message":"id：不能空着"}]}');
  /** What a route answers when `cause` is thrown in it, and what it prints. */
  const crash = async (cause: unknown): Promise<{ reply: string; log: string }> => {
    const { error } = console;
    let log = '';
    console.error = (...parts) => { log += format(...parts); };
    const reply = await answer(() => { throw cause; });
    console.error = error;
    return { reply, log };
  };
  const { reply, log } = await crash(new Error('DETAIL'));
  check('anything else is for the server log only', reply === '500 {"code":"internal","error":"服务器出错了，请稍后再试。"}' && log.startsWith('Test failed: Error: DETAIL\n'), `${reply} ${log}`);
  const places = log.split('\n').slice(1);
  check('which tells where it was, as far as the code is ours', places.length > 0 && places.length <= 4 && places[0].includes('room-access.test.ts') && !/node:|node_modules/.test(log), log);
  const loaded = await crash(Object.assign(new Error('DETAIL', { cause: new Error('SECRET') }), { requestBody: 'SECRET' }));
  check('but nothing that an error object carries along', loaded.log.includes('DETAIL') && !loaded.log.includes('SECRET'), loaded.log);
  const parsing = (text: string): unknown => { try { return JSON.parse(text); } catch (cause) { return cause; } };
  for (const text of ['秘密', '{"a": 秘密}', `{"${'秘密'.repeat(40)}": }`, `["${'秘密'.repeat(40)}", x]`]) {
    const unread = await crash(parsing(text));
    check('nor what a parser could not read', unread.log.startsWith('Test failed: SyntaxError: Unexpected token') && !unread.log.includes('秘密'), unread.log);
  }
}

console.log('The gate:');
{
  const classic = classicRoom();
  const detective = detectiveRoom();
  const asPlayer = (room: Room, playerId = room.hostPlayerId): Request => new Request('http://localhost/', { headers: { cookie: `mm_auth_${room.id}=${signToken(room.id, playerId)}` } });
  const stranger = new Request('http://localhost/');
  /** The kind of room somebody gets into, or the answer that turns them away. */
  const outcome = async (attempt: () => { room: Room } | Promise<{ room: Room }>): Promise<string> => {
    const response = await route('Gate', async () => Response.json({ mode: roomMode((await attempt()).room) }))(stranger, { params: Promise.resolve({}) });
    const { mode, code, error } = (await response.json()) as Refusal['problem'] & { mode?: string };
    return mode ? `seat ${mode}` : `${response.status} ${code} ${error}`;
  };
  const gate = (...asked: Parameters<typeof takeSeat>): Promise<string> => outcome(() => takeSeat(...asked));
  const [unseated, removed, missing, otherMode] = ['401 unauthenticated 你还没有加入这个房间。', '401 unauthenticated 你已经不在这个房间里了。', '404 not_found 房间不存在，可能已经过期。', '409 wrong_mode 这个房间玩的是另一种模式。'];
  check('members get in', await gate(asPlayer(classic), classic.id, 'classic') === 'seat classic' && await gate(asPlayer(detective), detective.id) === 'seat detective');
  check('classic routes turn detective rooms away', await gate(asPlayer(detective), detective.id, 'classic') === otherMode);
  check('detective routes turn classic rooms away', await gate(asPlayer(classic), classic.id, 'detective') === otherMode);
  for (const room of [classic, detective]) {
    check(`${roomMode(room)} rooms are closed to strangers and to those who had to leave`, await gate(stranger, room.id) === unseated && await gate(asPlayer(room, 'gone'), room.id) === removed);
    check(`a ${roomMode(room)} room that is gone is not found`, await gate(asPlayer({ ...room, id: 'nope' }), 'nope', roomMode(room)) === missing);
  }
  const seated = seatReply(stranger, detective, detective.hostPlayerId);
  check('a new seat comes with its cookie', seated.headers.get('set-cookie')?.startsWith(`mm_auth_${detective.id}=${detective.hostPlayerId}.`) === true);
  check('which alone knows the secret id of the player', JSON.stringify(await seated.json()) === JSON.stringify({ roomId: detective.id, code: detective.code }));

  check('classic routes get the scenario along with the seat', takeClassicSeat(asPlayer(classic), classic.id).scenario.id === scenario.id);
  const lost = createRoom({ scenarioId: 'nowhere', hostName: '甲', caseState: createCaseState() });
  check('a detective room without its case counts as gone', await gate(asPlayer(lost), lost.id) === missing);
  const outdated = createRoom({ scenarioId: 'nowhere', hostName: '甲' });
  const over = '404 outdated 这个案子后来改过，这一局接不上了。重新开一间吧。';
  check('in a classic one the players are told why it cannot go on', await gate(asPlayer(outdated), outdated.id) === over);
  check('nobody else learns of it', await gate(stranger, outdated.id) === unseated);
  const recast = { ...scenario, characters: scenario.characters.map(person => ({ ...person, id: `${person.id}x` })) };
  updateRoom(outdated.id, room => ({ ...room, status: 'in_progress', customScenario: recast, characterControl: { ch_a: { kind: 'npc' }, ch_b: { kind: 'npc' }, ch_c: { kind: 'npc' } } }));
  check('so is one whose people are others now', await outcome(() => takeClassicSeat(asPlayer(outdated), outdated.id)) === over);

  const votes = (player: Request, body: BodyInit = '{"accusedCharacterId":"ch_a"}'): Request => new Request(player, { method: 'POST', body, duplex: 'half' } as RequestInit);
  const send = (request: Request, { id }: Room): Promise<string> => outcome(() => takeClassicRequest(request, id, voteRequest));
  const vote = await takeClassicRequest(votes(asPlayer(classic)), classic.id, voteRequest);
  check('a classic action comes with its seat, its scenario and its body', vote.player.id === classic.hostPlayerId && vote.scenario.id === scenario.id && vote.body.accusedCharacterId === 'ch_a');
  const uninvited = [votes(stranger), votes(asPlayer(detective)), votes(asPlayer(outdated))];
  check('nothing is read for a stranger, or for a room where it leads nowhere', await send(uninvited[0], classic) === unseated && await send(uninvited[1], detective) === otherMode && await send(uninvited[2], outdated) === over && uninvited.every(({ bodyUsed }) => !bodyUsed));
  check('a body that makes no sense is refused', await send(votes(asPlayer(classic), '{}'), classic) === '400 bad_request 请求的格式不对。');
  /** A body during whose arrival something happens. */
  const meanwhile = (happens: () => void): ReadableStream<Uint8Array> => new ReadableStream<Uint8Array>({
    pull(controller) {
      happens();
      controller.enqueue(new TextEncoder().encode('{"accusedCharacterId":"ch_a"}'));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const later = await takeClassicRequest(votes(asPlayer(classic), meanwhile(() => updateRoom(classic.id, room => ({ ...room, currentPhase: 'VOTING' })))), classic.id, voteRequest);
  check('the room is the one that the body finds on its arrival', later.room.currentPhase === 'VOTING');
  check('a seat can be lost on the way', await send(votes(asPlayer(classic), meanwhile(() => updateRoom(classic.id, room => ({ ...room, players: [] })))), classic) === removed);
}

console.log('Limits:');
{
  const limit = new RateLimit(3, 1000);
  const taken = [0, 10, 20, 30, 999].map(at => limit.allow('a', at));
  check('the share of a window can be used up', taken.join() === 'true,true,true,false,false');
  check('others are not affected', limit.allow('b', 40));
  check('it comes back as the window moves on', limit.allow('a', 1005) && !limit.allow('a', 1006));
  limit.allow('c', 5000);
  check('quiet keys are forgotten', (limit as unknown as { hits: Map<string, number[]> }).hits.size === 1);
  const ip = (headers: Record<string, string>): string => clientIp(new Request('http://localhost/', { headers }));
  check('the first forwarded address counts', ip({ 'x-forwarded-for': '10.0.0.7, 172.16.0.1' }) === '10.0.0.7' && ip({ 'x-real-ip': '10.0.0.8' }) === '10.0.0.8' && ip({}) === 'unknown');
}

console.log('Request bodies:');
{
  const post = (body: string): Request => new Request('http://localhost/', { method: 'POST', body });
  const requestId = newRequestId();
  const actions: Record<CaseAction['type'], CaseAction> = {
    begin: { type: 'begin' }, advance: { type: 'advance', from: 'act1' }, visit: { type: 'visit', sceneId: 'sc_1' }, inspect: { type: 'inspect', hotspotId: 'hs_1' },
    examine: { type: 'examine', pointId: 'ex_1' }, meet: { type: 'meet', characterId: 'ch_a' }, ask: { type: 'ask', topicId: 'tp_1' },
    show: { type: 'show', characterId: 'ch_a', cardId: 'ev_1' }, confront: { type: 'confront', characterId: 'ch_a', statementId: 'st_1', cardId: 'ev_1' },
    link: { type: 'link', deductionId: 'dd_1', cardIds: ['ev_1', 'st_1'] }, conclude: { type: 'conclude', deductionId: 'dd_1', optionId: 'a' }, hint: { type: 'hint' },
    accuse: { type: 'accuse', culpritId: 'ch_a', methodId: 'a', motiveId: 'b' }, withdraw: { type: 'withdraw' }, refute: { type: 'refute', roundId: 'sd_1', cardId: 'ev_1' },
    retry: { type: 'retry' }, reveal: { type: 'reveal' },
  };
  /** What the schema makes of a body, or undefined when it is refused. */
  const read = async <T>(body: unknown, schema: ZodType<T>): Promise<T | undefined> => {
    try {
      return await readBody(post(typeof body === 'string' ? body : JSON.stringify(body)), schema);
    } catch (cause) {
      if (cause instanceof Refusal && cause.problem.code === 'bad_request') return undefined;
      throw cause;
    }
  };
  const known = await Promise.all(Object.values(actions).map(action => read({ requestId, action }, caseRequest)));
  check('every action of the contract is accepted', known.every((request, i) => JSON.stringify(request?.action) === JSON.stringify(Object.values(actions)[i])));
  const accepts = async (schema: ZodType, ...bodies: unknown[]): Promise<boolean> => (await Promise.all(bodies.map(body => read(body, schema)))).every(Boolean);
  check('so is everything that the classic screens send', await accepts(advanceRequest, { expectedPhase: 'INTRO' }, { expectedPhase: 'VOTING', force: true }, { expectedPhase: 'INTRO', auto: true })
    && await accepts(groupChatRequest, { id: requestId, message: '你好' }, { nudge: true }) && await accepts(privateChatRequest, { id: requestId, targetCharacterId: 'ch_a', message: '你好' })
    && await accepts(searchRequest, { locationId: 'sc_1' }) && await accepts(presentRequest, { clueId: 'ev_01' }) && await accepts(voteRequest, { accusedCharacterId: 'ch_a' }));
  check('one more game needs to know whether it was offered by somebody', await accepts(againRequest, { follow: true }, { follow: false }) && !(await accepts(againRequest, {})));
  const refused = async (body: unknown): Promise<boolean> => (await read(body, caseRequest)) === undefined;
  check('unknown actions and fields are refused', await refused({ requestId, action: { type: 'win' } }) && await refused({ requestId, action: { type: 'begin', isHost: true } }) && await refused({ requestId, action: actions.begin, playerId: 'x' }));
  check('missing fields are refused', await refused({ requestId, action: { type: 'visit' } }) && await refused({ requestId, action: { type: 'advance', from: 'act3' } }) && await refused({ action: actions.begin }));
  check('so is a line without an id: nobody could tell whether it was sent twice', !await accepts(groupChatRequest, { message: '你好' }) && !await accepts(privateChatRequest, { targetCharacterId: 'ch_a', message: '你好' }));
  check('request ids have 16 to 40 characters', await refused({ requestId: 'short', action: actions.begin }) && await refused({ requestId: 'x'.repeat(41), action: actions.begin }));
  check('anything that is not JSON is refused', await refused('') && await refused('{') && await refused('null') && await refused('[]'));
  check('a limit counts bytes, and a body may use it up', await readText(post('示例'), 6) === '示例' && await readText(post('示例'), 5) === undefined);
  const padded = (spaces: number): string => JSON.stringify({ requestId, action: actions.begin }) + ' '.repeat(spaces);
  check('bodies over 8 KB are refused', !(await refused(padded(1000))) && await refused(padded(9000)));
  let parts = 0;
  const upload = new ReadableStream<Uint8Array>({
    pull(controller) {
      parts += 1;
      if (parts <= 100) controller.enqueue(new Uint8Array(1024));
      else controller.close();
    },
  });
  const tooMuch = await readBody(new Request('http://localhost/', { method: 'POST', body: upload, duplex: 'half' } as RequestInit), caseRequest).catch((cause: Refusal) => cause.problem.code);
  check('but read to their end, or they would block the connection', tooMuch === 'bad_request' && parts === 101);
  check('what classic players say is trimmed and cut', (await read({ id: requestId, targetCharacterId: 'ch_a', message: ` ${'话'.repeat(2100)}` }, privateChatRequest))?.message === '话'.repeat(2000));
  const long = await read({ requestId, characterId: 'ch_a', text: '长'.repeat(201) }, askRequest);
  check('a question that is too long gets as far as the rules, which explain it', long?.text.length === 201);
  const named = async (name: string): Promise<string | undefined> => (await read({ name }, joinRequest))?.name;
  check('names are trimmed and cut', await named(`  ${'名'.repeat(50)}`) === '名'.repeat(20));
  check('a name is one line of what can be seen', await named('甲\n\t 乙\u202E丙\u200B\u0007') === '甲 乙丙' && await named('\u200B\u3164\u2800 ') === '');
  check('it is never cut inside a character', await named(`${'名'.repeat(19)}👩🏽甲`) === `${'名'.repeat(19)}👩🏽` && await named('甲\uD83D') === '甲');
  const order = (text: string) => {
    let wanted: ReturnType<typeof newRoom.parse> | undefined;
    const problem = problemOf(() => { wanted = parseBody(text, newRoom); });
    return problem?.code ?? JSON.stringify(wanted);
  };
  check('for a detective room the case is enough', order('{"mode":"detective","caseId":"mini-case"}') === '{"mode":"detective","caseId":"mini-case","hostName":""}');
  check('a classic one starts out as a standard game without a clock', order('{"mode":"classic","caseId":"mini-case"}') === '{"mode":"classic","caseId":"mini-case","hostName":"","flowId":"standard","autoAdvance":false}');
  check('it can bring its scenario along, whatever that is', ['{}', 'null', '"剧本"'].every(custom => order(`{"mode":"classic","customScenario":${custom}}`).endsWith(`"customScenario":${custom}}`)));
  check('an order that makes no sense opens no room', [
    'null', '[]', '{', '{}', '{"caseId":"mini-case"}', '{"hostName":{}}', '{"mode":"detective"}', '{"mode":"other"}', '{"mode":"classic","scenarioId":"mini-case"}', '{"mode":"classic","flowId":"endless"}',
    '{"mode":"detective","caseId":"mini-case","customScenario":{}}',
  ].every(text => order(text) === 'bad_request'));
}

finish();
