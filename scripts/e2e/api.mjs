// Plays the development case over real HTTP, the way tablets do, and checks what the server promises them:
//
//   node scripts/dev/serve.mjs w1 MM_HOST_GRACE_MS=3000 GOOGLE_GENERATIVE_AI_API_KEY= ANTHROPIC_API_KEY=
//   node scripts/e2e/api.mjs http://localhost:4101
//
// The variables make the server replace an absent host quickly and do without a language model. Run it once more with
// MM_FAKE_LLM=slow added: what happens while a model is still thinking can only be checked with one that takes its time.
// Prints the checks that failed and one line of totals. The rooms it opens stay behind in the database of that server.

import { connect } from 'node:net';

import { toScenario } from '../../lib/case-engine/classic-adapter.ts';
import { miniAssets, miniCase } from '../../tests/fixtures/mini-case.ts';
import { ACT1, ACT2, RIGHT, WIN, ask, confront, inspect, meet, start, visit } from '../../tests/support/game.ts';
import { asOffered, isChoice } from '../../tests/support/options.ts';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base.startsWith('http://')) {
  console.error('usage: api.mjs http://localhost:41NN');
  process.exit(2);
}

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed += 1;
  else failures.push(detail === undefined ? name : `${name} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`);
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const newId = () => crypto.randomUUID().slice(0, 32);
/** The refusal in a reply, or the result of the action when there was none. */
const codeOf = ({ status, data }) => (data.code ? `${status} ${data.code}` : data.outcome?.result);

// ───────────────────────── devices ─────────────────────────

/** Everything the server ever said, for the search for secrets at the end. */
const received = [];
function parse(path, { status }, text) {
  if (!/^[[{]/.test(text)) throw new Error(`${path} answered ${status} with something that is not JSON`);
  received.push({ path, status, text });
  return JSON.parse(text);
}
const network = `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;

/** A browser with its own cookies and network address, sitting in at most one room. */
class Device {
  static all = [];
  cookies = new Map();
  constructor() {
    this.address = `${network}.${Device.all.push(this)}`;
  }

  get cookie() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }
  /** What the server knows this player by. Only the cookie says it. */
  get secretId() {
    return this.cookies.get(`mm_auth_${this.roomId}`)?.split('.')[0];
  }
  /** GET without a body, POST with one. A string is sent as it is. */
  async fetch(path, { body, headers, signal } = {}) {
    const response = await fetch(base + path, {
      signal,
      headers: { 'content-type': 'application/json', 'x-forwarded-for': this.address, cookie: this.cookie, ...headers },
      ...(body === undefined ? {} : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
      if (/Max-Age=0/i.test(line)) this.cookies.delete(name);
      // On plain http a tablet drops a Secure cookie without a word.
      else if (!/; Secure/i.test(line)) this.cookies.set(name, value);
    }
    return response;
  }
  async json(path, options) {
    const response = await this.fetch(path, options);
    return { status: response.status, headers: response.headers, data: parse(path, response, await response.text()) };
  }

  async open() {
    this.sit(await this.json('/api/room', { body: { mode: 'detective', caseId: 'mini-case', hostName: '甲' } }));
    return this;
  }
  async openClassic() {
    this.sit(await this.json('/api/room', { body: { mode: 'classic', hostName: '甲', customScenario: toScenario(miniCase, miniAssets) } }));
    return this;
  }
  async join(room) {
    const reply = await this.json(`/api/room/${room.roomId}/join`, { body: { name: '乙' } });
    if (reply.status === 200) this.sit(reply);
    return reply;
  }
  sit({ data }) {
    Object.assign(this, data);
  }

  act(action, requestId = newId()) {
    return this.json(`/api/room/${this.roomId}/case`, { body: { requestId, action } });
  }
  /** Plays actions by the ids of the case file, one after another, and returns the last answer. */
  async play(...actions) {
    let reply;
    for (const authored of actions) {
      const action = isChoice(authored) ? asOffered(authored, miniCase, await this.view()) : authored;
      reply = await this.act(action);
      if (reply.status !== 200) throw new Error(`${JSON.stringify(action)} was refused: ${JSON.stringify(reply.data)}`);
    }
    return reply.data;
  }
  async view() {
    return (await this.json(`/api/room/${this.roomId}/state`)).data;
  }
  async self() {
    return (await this.view()).detectives.find(person => person.isSelf);
  }
  kick(publicId) {
    return this.json(`/api/room/${this.roomId}/kick`, { body: { publicId } });
  }
  /** An action of classic mode, or `state`. Not recorded: there, players read their scripts and in the end the truth. */
  async send(action, body) {
    const response = await this.fetch(`/api/room/${this.roomId}/${action}`, { body });
    return { status: response.status, data: await response.json() };
  }
  /** Classic mode: one of those whom this player does not play. The roles are dealt at random. */
  async anotherSuspect() {
    const { yourCharacter } = (await this.send('state')).data;
    return miniCase.characters.find(({ id }) => id !== yourCharacter.id).id;
  }
  async ask(question) {
    const response = await this.fetch(`/api/room/${this.roomId}/case/ask`, { body: { requestId: newId(), ...question } });
    const text = await response.text();
    const events = text.split('\n').filter(line => line.startsWith('data: ')).map(line => parse('ask', response, line.slice(6)));
    return { status: response.status, text, events, code: response.ok ? undefined : parse('ask', response, text).code };
  }

  /** Opens the event stream and waits until the server counts this device as present. */
  async listen() {
    this.events = [];
    this.stream = newId();
    this.connection = new AbortController();
    const response = await this.fetch(`/api/room/${this.roomId}/events?stream=${this.stream}`, { signal: this.connection.signal });
    this.reading = this.read(response);
    await this.hears(event => event.type === 'room_state');
    return this;
  }
  async read(response) {
    const decoder = new TextDecoder();
    let rest = '';
    try {
      for await (const chunk of response.body) {
        const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
        rest = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const event = parse('events', response, line.slice(6));
          this.events.push(event);
          if (event.type === 'ping') void this.sayHere(true).catch(() => {});
        }
      }
    } catch { /* closed by leave() */ }
  }
  /** What a page answers to a ping, and what it says when it is put away. */
  sayHere(here) {
    return this.json(`/api/room/${this.roomId}/events`, { body: { stream: this.stream, here } });
  }
  async hears(test, ms = 3000) {
    const deadline = Date.now() + ms;
    for (;;) {
      const event = this.events.find(test);
      if (event || Date.now() > deadline) return event;
      await wait(20);
    }
  }
  async leave() {
    this.connection.abort();
    await this.reading;
  }
}

const newRoom = async (...actions) => {
  const device = await new Device().open();
  await device.play(...actions);
  return device;
};
/** A game of classic mode that has come to `phase`, with one player. The server plays the other suspects. */
const classicRoom = async phase => {
  const device = await new Device().openClassic();
  let { data } = await device.send('start', {});
  while (data.room.currentPhase !== phase) ({ data } = await device.send('advance', { expectedPhase: data.room.currentPhase }));
  return device;
};
/** Words in classic mode, for everybody or for one of the others: a route and its body. */
const say = (message, targetCharacterId) => {
  const line = { id: newId(), message };
  return targetCharacterId ? ['private-chat', { ...line, targetCharacterId }] : ['group-chat', line];
};

/** Sends something over a connection of its own and returns the statuses of the first `count` answers. */
const raw = (sent, count) => new Promise(resolve => {
  let answers = '';
  const statuses = () => answers.match(/(?<=^HTTP\/1\.1 )\d+/gm) ?? [];
  const { hostname, port } = new URL(base);
  const socket = connect(Number(port), hostname).setTimeout(10_000, () => socket.destroy());
  socket.on('data', chunk => {
    answers += chunk;
    if (statuses().length >= count) socket.destroy();
  });
  socket.on('error', () => {}).on('close', () => resolve(statuses().join()));
  socket.write(sent);
});
const headOf = (path, cookie = '') => `POST ${path} HTTP/1.1\r\nHost: localhost\r\nCookie: ${cookie}\r\nContent-Length: 200000\r\n\r\n`;
/** Two requests over one connection, the way a proxy passes on what different players send. The first one is too big. */
const hugeAndNext = (path, cookie) => raw(`${headOf(path, cookie)}${'x'.repeat(200_000)}GET /api/cases HTTP/1.1\r\nHost: localhost\r\n\r\n`, 2);

/** Sends the same request again and again. In portions: connections beyond what the server's socket queues are refused. */
async function flood(times, send) {
  const replies = [];
  while (replies.length < times) replies.push(...await Promise.all(Array.from({ length: 25 }, send)));
  return replies;
}

// ───────────────────────── what is checked ─────────────────────────

async function twoPlayersSolveTheCase() {
  const host = await (await new Device().open()).listen();
  const guest = new Device();
  await guest.join(host);
  await guest.listen();
  const [hostSeat, guestSeat] = [await host.self(), await guest.self()];
  check('the player who opened the room is the host', hostSeat.isHost && !guestSeat.isHost);
  check('guests cannot start', codeOf(await guest.act({ type: 'begin' })) === '403 host_only');

  // The guest does every other step, except for those that are up to the host.
  const forHost = new Set(['begin', 'advance', 'accuse']);
  const steps = [...ACT1, ...ACT2, ...WIN];
  for (const [i, action] of steps.entries()) await (forHost.has(action.type) || i % 2 ? host : guest).play(action);

  const [mine, theirs] = [await host.view(), await guest.view()];
  check('a perfect case ends perfectly', mine.epilogue?.ending === 'perfect' && mine.epilogue.truth?.score.rank === 'S', mine.epilogue?.ending);
  check('both players share all progress', mine.evidence.length === 8 && JSON.stringify({ ...mine, detectives: null }) === JSON.stringify({ ...theirs, detectives: null }));
  check('both seats are shown as connected', mine.detectives.every(person => person.connected));

  await guest.hears(event => event.type === 'case_changed' && event.rev === mine.rev);
  const news = guest.events.filter(event => event.type === 'case_changed');
  const revs = news.map(event => event.rev);
  check('every step is announced once, in order', news.length >= steps.length && revs.every((rev, i) => !i || rev === revs[i - 1] + 1), revs.join());
  check('announcements name who did what kind of thing', news.some(event => event.byPublicId === hostSeat.publicId && event.kind === 'stage') && news.some(event => event.byPublicId === guestSeat.publicId && event.kind === 'gain')
    && ['break', 'deduce', 'talk'].every(kind => news.some(event => event.kind === kind)));
  check('announcements carry no content', news.every(event => Object.keys(event).sort().join() === 'byPublicId,kind,rev,type'));

  const card = (await guest.json('/api/cases')).data.find(entry => entry.id === 'mini-case');
  check('the home screen remembers the best rank', card.bestRank === 'S' && card.games.length === 1 && card.games[0].finished, card);
  await Promise.all([host.leave(), guest.leave()]);
}

async function otherEndings() {
  const accused = (culpritId, methodId) => ({ ...RIGHT, culpritId, methodId });
  const refute = cardId => ({ type: 'refute', roundId: 'sd_1', cardId });

  const solved = await newRoom(...ACT1, ...ACT2, accused('ch_b', 'a'), ...WIN.slice(1));
  check('the right person for the wrong reason: solved', (await solved.view()).epilogue.ending === 'solved');

  const wrong = await newRoom(...ACT1, ...ACT2, accused('ch_a', 'c'));
  const lost = await wrong.view();
  check('the wrong person: the truth stays hidden', lost.epilogue.ending === 'wrong' && !lost.epilogue.truth);
  const [game] = (await wrong.json('/api/cases')).data.find(entry => entry.id === 'mini-case').games;
  check('a lost case can be continued', game.roomId === wrong.roomId && !game.finished, game);
  const back = (await wrong.play({ type: 'retry' })).view;
  check('a retry leads back to the last act with everything found', back.stage === 'act2' && back.evidence.length === lost.evidence.length && back.canAdvance);
  const second = (await wrong.play({ type: 'advance', from: 'act2' }, ...WIN)).view.epilogue;
  check('the second attempt is a B at best', second.ending === 'perfect' && second.truth.score.rank === 'B', second.truth?.score.rank);

  const cold = await newRoom(...ACT1, ...ACT2, RIGHT, refute('ev_01'), refute('ev_03'), refute('ev_04'));
  check('three misses in the showdown: the case goes cold', (await cold.view()).epilogue.ending === 'cold');
  check('giving up shows the truth, once and for all', (await cold.play({ type: 'reveal' })).view.epilogue.truth?.score.rank === 'C' && codeOf(await cold.act({ type: 'retry' })) === '409 wrong_stage');
}

async function nothingHappensTwice() {
  const player = await newRoom(...start, visit('sc_1'), inspect('hs_102'), meet('ch_a'), ask('tp_01'));
  // Whether every copy of a request got the outcome of the first one and none of them changed the room again.
  const alike = replies => new Set(replies.map(({ data }) => JSON.stringify([data.outcome, data.view.rev]))).size === 1;

  const requestId = newId();
  const finds = await Promise.all(Array.from({ length: 5 }, () => player.act(inspect('hs_101'), requestId)));
  check('five copies arriving together count as one', alike(finds) && finds[0].data.outcome.gained.length === 1);

  for (const [name, action, effect] of [
    ['a resent hint is the same hint', { type: 'hint' }, 'hint'],
    ['a resent mistake costs credibility once', confront('ch_a', 'st_01', 'ev_01'), 'credibility_lost'],
    ['a resent breakthrough plays its scene again', confront('ch_a', 'st_01', 'ev_02'), 'breakthrough'],
  ]) {
    const id = newId();
    const replies = [await player.act(action, id), await player.act(action, id)];
    check(name, alike(replies) && replies[0].data.outcome.effect === effect && replies[0].data.view.credibility === replies[1].data.view.credibility, replies[0].data.outcome.effect);
  }
}

/** In the case file they are letters, and an author has favourites among those. */
async function optionsGoByOtherNames() {
  const choice = ACT1.find(isChoice), before = ACT1.slice(0, ACT1.indexOf(choice));
  const rooms = await Promise.all([newRoom(...before), newRoom(...before)]);
  const [names, others] = (await Promise.all(rooms.map(room => room.view()))).map(({ deductions }) => deductions.flatMap(({ options = [] }) => options.map(({ id }) => id)));
  check('explanations have a name of their own in every room', names.length === 3 && ![choice.optionId, ...others].some(name => names.includes(name)), names.join());
  check('what the case file calls them is not understood', codeOf(await rooms[0].act(choice)) === '400 bad_request');
}

async function aFullRoom() {
  const host = await (await newRoom(...start, visit('sc_1'), visit('sc_2'), meet('ch_a'), meet('ch_b'), meet('ch_c'))).listen();
  const guests = [new Device(), new Device(), new Device()];
  const late = await guests[0].join(host);
  check('a room can be joined in the middle of the case', late.status === 200 && (await guests[0].view()).suspects.every(person => person.met));
  const { publicId } = await guests[0].self();
  await guests[0].join(host);
  check('joining again returns to the same seat', (await guests[0].self()).publicId === publicId);

  // Two players doing the same ten things at the same moment.
  const actions = [...['hs_101', 'hs_102', 'hs_103', 'hs_201', 'hs_203'].map(inspect), ...['tp_01', 'tp_02', 'tp_04', 'tp_05', 'tp_06'].map(ask)];
  const before = (await host.view()).rev;
  const replies = await Promise.all(actions.flatMap(action => [host.act(action), guests[0].act(action)]));
  const results = replies.map(reply => reply.data.outcome?.result);
  const after = await host.view();
  check('of 20 requests at once none is lost', new Set(replies.map(reply => reply.data.view?.rev)).size === 20 && after.rev === before + 20, after.rev - before);
  check('each find is made exactly once', actions.every((_, i) => [results[2 * i], results[2 * i + 1]].sort().join() === 'noop,ok'), results.join());
  check('and all of them are there', after.evidence.length === 3 && after.statements.length === 5 && after.suspects.flatMap(person => person.topics).filter(topic => topic.done).length === 5);

  await guests[0].listen();
  for (const guest of guests.slice(1)) {
    await guest.join(host);
    await guest.listen();
  }
  const fifth = new Device();
  const refusal = await fifth.join(host);
  check('a fifth player is turned away', refusal.status === 409 && refusal.data.code === 'not_available', refusal.data);
  check('the room code says how many are there', (await fifth.json(`/api/room/resolve/${host.code}`)).data.playerCount === 4);

  const target = (await guests[2].self()).publicId;
  check('only the host can remove somebody', (await guests[1].kick(target)).data.code === 'host_only' && (await host.kick('nobody')).data.code === 'not_available');
  const kicked = await host.kick(target);
  const state = await guests[2].json(`/api/room/${host.roomId}/state`);
  check('a removed player loses the seat', kicked.status === 200 && state.status === 401 && state.data.code === 'unauthenticated' && codeOf(await guests[2].act(visit('sc_1'))) === '401 unauthenticated');
  check('and does not get another one', codeOf(await guests[2].join(host)) === '403 removed');
  check('which makes room for somebody else', (await fifth.join(host)).status === 200);
  await Promise.all([host, ...guests].map(device => device.leave()));
}

async function theHostLeaves() {
  const owner = await (await newRoom({ type: 'begin' })).listen();
  const guest = new Device();
  await guest.join(owner);
  await guest.listen();
  const { publicId } = await guest.self();
  const advance = { type: 'advance', from: 'prologue' };
  check('only the host moves the case on', codeOf(await guest.act(advance)) === '403 host_only');
  await owner.leave();
  check('everybody sees that the host is gone', Boolean(await guest.hears(event => event.type === 'presence' && !event.connected)));
  const change = await guest.hears(event => event.type === 'host_change', 8000);
  check('after a while somebody else stands in', change?.hostPublicId === publicId, change ?? 'no host_change: was the server started with MM_HOST_GRACE_MS?');
  check('and can move the case on', codeOf(await guest.act(advance)) === 'ok');
  await owner.listen();
  check('the owner takes over again at once', (await owner.self()).isHost && !(await guest.self()).isHost && codeOf(await guest.act({ type: 'advance', from: 'act1' })) === '403 host_only');

  await Promise.all([owner.leave(), guest.leave()]);
  await wait(200);
  const finder = new Device();
  const info = (await finder.json(`/api/room/resolve/${owner.code.toLowerCase()}`)).data;
  check('the room code finds an abandoned room', info.roomId === owner.roomId && info.mode === 'detective' && info.playerCount === 0 && info.scenarioTitle === miniCase.title, info);
  await finder.join(info);
  check('whoever enters it does not take the lead from a host who has only just left', info.led && !(await finder.self()).isHost);
  await finder.listen();
  await finder.hears(event => event.type === 'host_change', 8000);
  check('but after a while', (await finder.self()).isHost);
  await finder.leave();
}

/** 再来一局, a route that both modes share. */
async function oneMoreGame() {
  const [host, guest] = [await new Device().open(), new Device()];
  const { roomId } = host;
  const again = (device, follow = false) => device.json(`/api/room/${roomId}/again`, { body: { follow } });
  await guest.join(host);
  check('there is no next game before the end of this one', codeOf(await again(host)) === '409 wrong_stage');
  await host.play(...ACT1, ...ACT2, ...WIN);
  check('and none to follow before somebody has opened it', codeOf(await again(host, true)) === '409 not_available');

  const replies = await Promise.all([again(host), again(guest)]);
  const [next] = replies.map(({ data }) => data);
  check('two who ask for it in the same moment meet in a new room', next.roomId !== roomId && replies.every(({ status, data }) => status === 200 && data.roomId === next.roomId), replies.map(({ data }) => data));
  const told = (await Promise.all([host.view(), guest.view()])).map(({ nextGameBy = '-' }) => nextGameBy).join();
  check('only the second one is told who was first', ['-,甲', '乙,-'].includes(told), told);
  check('asking once more leads to the same room', (await again(host, true)).data.roomId === next.roomId);

  host.sit(replies[0]);
  guest.sit(replies[1]);
  const seats = await Promise.all([host.self(), guest.self()]);
  check('there each of them has a seat, under the old name', seats.map(({ name }) => name).join() === '甲,乙' && seats[0].isHost !== seats[1].isHost, seats);
  check('and whoever was first begins', codeOf(await (seats[0].isHost ? host : guest).act({ type: 'begin' })) === 'ok');
}

/** Classic mode: the others are reading, nobody touches anything, and the game has to go on without the host. */
async function aSuspectLeaves() {
  const [owner, guest] = [await new Device().openClassic(), new Device()];
  await guest.join(owner);
  await Promise.all([owner.listen(), guest.listen()]);
  await owner.send('start', {});
  const advance = { expectedPhase: 'READING' };
  check('classic: only the host moves the game on', (await guest.send('advance', advance)).data.code === 'host_only');
  await owner.leave();
  await guest.hears(event => event.type === 'host_change', 8000);
  const { data: { you, room } } = await guest.send('state');
  const absent = room.players.find(player => !player.isSelf);
  check('classic: somebody else leads on, and an NPC plays the absent suspect', room.hostPublicId === you.publicId && absent.controlledByNpc && !absent.connected);
  check('classic: and the game goes on', (await guest.send('advance', advance)).data.room.currentPhase !== 'READING');
  await owner.listen();
  const back = (await owner.send('state')).data;
  check('classic: whoever returns gets both back', back.room.hostPublicId === back.you.publicId && !back.room.players.some(player => player.controlledByNpc));
  await Promise.all([owner.leave(), guest.leave()]);
}

async function theTwoModesStayApart() {
  const detective = await newRoom(...start);
  const paths = ['start', 'advance', 'vote', 'group-chat', 'private-chat', 'investigate', 'present-clue'];
  const refusals = await Promise.all(paths.map(path => detective.json(`/api/room/${detective.roomId}/${path}`, { body: {} })));
  check('classic routes refuse a detective room', refusals.every(({ status, data }) => status === 409 && data.code === 'wrong_mode'), refusals.map(reply => reply.status));

  const classic = new Device();
  const card = (await classic.json('/api/cases')).data.find(({ theme }) => theme !== 'tutorial'), { id: caseId, title } = card;
  classic.sit(await classic.json('/api/room', { body: { mode: 'classic', caseId, hostName: '甲' } }));
  check('detective routes refuse a classic room', codeOf(await classic.act({ type: 'begin' })) === '409 wrong_mode' && (await classic.ask({ characterId: 'ch_a', text: '你好' })).code === 'wrong_mode');
  const info = (await classic.json(`/api/room/resolve/${classic.code}`)).data;
  check('the room code tells the mode and the case', info.mode === 'classic' && info.scenarioTitle === title && info.playerCount === 1);
  check('and what a classic case looks like', info.theme === card.theme && info.description === card.blurb && info.picture?.src === card.keyart?.src);
}

/** What the players of classic mode may not do, from the opening of the room to the vote. */
async function classicRefusals() {
  const host = await new Device().openClassic();
  const guest = new Device();
  await guest.join(host);
  const refused = async (name, ...tries) => {
    const answers = [];
    for (const [device, path, body = {}] of tries) answers.push(codeOf(await device.json(`/api/room/${host.roomId}/${path}`, { body })));
    const expected = tries.map(([, , , code]) => code);
    check(name, answers.join() === expected.join(), answers.join());
  };
  const advance = async phase => {
    let { data } = await host.send('state');
    while (data.room.currentPhase !== phase) ({ data } = await host.send('advance', { expectedPhase: data.room.currentPhase }));
    return data;
  };
  await refused('before the start there is nothing to do yet', [guest, 'start', {}, '403 host_only'], [host, 'advance', {}, '409 wrong_stage'], [host, 'investigate', { locationId: 'sc_1' }, '409 wrong_stage'],
    [guest, ...say('你好'), '409 wrong_stage'], [guest, 'kick', { publicId: 'x' }, '403 host_only'], [host, 'kick', { publicId: 'x' }, '409 not_available']);
  await host.send('start', {});
  const late = await new Device().join(host);
  check('nobody can join after it', codeOf(late) === '409 wrong_stage', late.data);
  await refused('the host leads the game, step by step', [host, 'start', {}, '409 wrong_stage'], [guest, 'advance', {}, '403 host_only'], [host, 'advance', { expectedPhase: 'INTRO' }, '409 stale_phase'],
    [guest, 'advance', { auto: true }, '409 deadline_not_reached'], [host, 'kick', { publicId: 'x' }, '409 wrong_stage'], [guest, ...say('你好', await guest.anotherSuspect()), '409 wrong_stage']);
  const { yourCharacter } = await advance('INTRO');
  await refused('talking takes words and somebody else', [host, ...say(' '), '400 bad_request'], [host, ...say('你好', yourCharacter.id), '400 bad_request'],
    [host, ...say('你好', 'ch_x'), '409 not_available'], [host, 'present-clue', { clueId: 'ev_02' }, '409 not_available'],
    [host, 'investigate', { locationId: 'sc_1' }, '409 wrong_stage'], [host, 'vote', { accusedCharacterId: 'ch_a' }, '409 wrong_stage']);
  await advance('INVESTIGATION_1');
  await Promise.all([host.send('investigate', { locationId: 'sc_1' }), host.send('investigate', { locationId: 'sc_1' })]);
  await refused('a search takes a place that is open, and searches are counted', [guest, 'investigate', { locationId: 'sc_4' }, '409 not_available'], [guest, 'investigate', { locationId: 'sc_99' }, '409 not_available'],
    [host, 'investigate', { locationId: 'sc_2' }, '409 not_available'], [host, ...say('你好'), '409 wrong_stage']);
  await advance('VOTING');
  await Promise.all([host, guest].map(device => device.listen()));
  await refused('a vote takes somebody to vote for', [host, 'vote', { accusedCharacterId: 'ch_x' }, '409 not_available']);
  await host.send('vote', { accusedCharacterId: 'ch_b' });
  await refused('the host is told that somebody has not voted yet', [host, 'advance', { expectedPhase: 'VOTING' }, '409 awaiting_votes']);
  check('but need not wait', (await host.send('advance', { expectedPhase: 'VOTING', force: true })).status === 200);
  await Promise.all([host, guest].map(device => device.leave()));

  const broken = toScenario(miniCase, miniAssets);
  broken.characters[1].age = '三十';
  const { status, data } = await new Device().json('/api/room', { body: { mode: 'classic', hostName: '', customScenario: broken } });
  check('a scenario that cannot be played is refused with the reasons', status === 400 && data.code === 'invalid_scenario' && data.issues?.[0].message === '第 2 个人物的 age：要是数字', data);
}

async function classicBodies() {
  const player = await new Device().openClassic();
  const each = async (paths, status) => (await Promise.all(paths.map(path => status(`/api/room/${player.roomId}/${path}`)))).join();
  const actions = ['advance', 'vote', 'investigate', 'present-clue', 'group-chat', 'private-chat'];
  check('classic mode turns strangers away before their request has arrived', await each(actions, path => raw(`${headOf(path)}{`, 1)) === actions.map(() => '401').join());
  check('huge bodies are refused there as well', await each([...actions, 'kick'], path => hugeAndNext(path, player.cookie)) === [...actions, 'kick'].map(() => '400,200').join());
}

async function theCountIsFinal() {
  const player = await classicRoom('VOTING');
  const accusedCharacterId = await player.anotherSuspect();
  let reveal;
  // Three votes for three people are a tie, after which everybody votes once more.
  for (let round = 0; !reveal && round < 2; round += 1) {
    await player.send('vote', { accusedCharacterId });
    ({ reveal } = (await player.send('advance', { expectedPhase: 'VOTING' })).data);
  }
  check('everybody has voted when the votes are counted', reveal?.ballots.length === miniCase.characters.length, reveal?.ballots.length);
  check('nobody can vote after that', codeOf(await player.send('vote', { accusedCharacterId })) === '409 wrong_stage');
  await wait(6000);
  check('a model that answers now changes nothing', JSON.stringify((await player.send('state')).data.reveal) === JSON.stringify(reveal));
}

async function privateQuestions() {
  const player = await classicRoom('INTRO');
  const suspect = await player.anotherSuspect();
  const talk = async () => {
    const { room } = (await player.send('state')).data;
    return { lines: room.yourPrivateChats[suspect].map(({ role }) => role).join(), awaiting: room.awaiting };
  };
  const question = say('你好', suspect), asked = player.send(...question);
  await wait(500);
  const meanwhile = await talk();
  check('a private question is kept before it is answered', meanwhile.lines === 'player,npc' || (meanwhile.lines === 'player' && meanwhile.awaiting === suspect), meanwhile);
  const replies = await Promise.all([asked, player.send(...question)]);
  check('sent once more, it is answered once', replies.every(({ status }) => status === 200) && (await talk()).lines === 'player,npc', replies.map(({ status }) => status));
  const statuses = (await flood(25, () => player.send(...say('你好', suspect)))).map(({ status }) => status);
  check('a flood of private questions is stopped', statuses.includes(200) && statuses.includes(429) && statuses.every(status => status === 200 || status === 429), statuses.join());
}

async function refusals() {
  const player = await new Device().open();
  check('nothing can be searched before the start', codeOf(await player.act(visit('sc_1'))) === '409 wrong_stage');
  check('an unknown action is refused', codeOf(await player.act({ type: 'win' })) === '400 bad_request');
  check('so are unknown fields', codeOf(await player.act({ type: 'begin', isHost: true })) === '400 bad_request');
  await player.play(...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), visit('sc_2'), inspect('hs_201'), inspect('hs_202'), meet('ch_a'), ask('tp_01'), ask('tp_02'));
  const locked = await Promise.all([visit('sc_4'), visit('sc_99'), inspect('hs_301'), inspect('hs_999'), ask('tp_03'), ask('tp_99')].map(action => player.act(action)));
  check('locked and unknown things get the same code', locked.every(reply => codeOf(reply) === '409 not_available'), locked.map(codeOf));
  check('the act cannot be left too early', codeOf(await player.act({ type: 'advance', from: 'act1' })) === '409 gate_closed');
  for (const cardId of ['ev_01', 'ev_03', 'ev_04', 'st_02']) await player.play(confront('ch_a', 'st_01', cardId));
  await player.play(confront('ch_a', 'st_02', 'ev_01'));
  check('without credibility nobody can be confronted', codeOf(await player.act(confront('ch_a', 'st_01', 'ev_02'))) === '409 no_credibility');

  const path = `/api/room/${player.roomId}/case`;
  check('broken JSON is refused', codeOf(await player.json(path, { body: '{' })) === '400 bad_request');
  const huge = await hugeAndNext(path, player.cookie);
  check('huge bodies are refused and do not hold up the next request', huge === '400,200', huge);
  const stranger = new Device();
  const closed = await Promise.all([
    stranger.json(`/api/room/${player.roomId}/state`),
    stranger.json(`/api/room/${player.roomId}/events`),
    stranger.json(`/api/room/${player.roomId}/kick`, { body: { publicId: 'x' } }),
    stranger.json(`/api/room/${player.roomId}/again`, { body: { follow: false } }),
    stranger.json(path, { body: { requestId: newId(), action: { type: 'begin' } } }),
    stranger.json(`${path}/ask`, { body: { requestId: newId(), characterId: 'ch_a', text: '你好' } }),
  ]);
  check('nothing works without a seat', closed.every(reply => codeOf(reply) === '401 unauthenticated'), closed.map(codeOf));
  check('unknown rooms are not found', codeOf(await stranger.json('/api/room/resolve/zzzzz')) === '404 not_found' && codeOf(await stranger.json('/api/room/nope/join', { body: { name: '乙' } })) === '404 not_found');
  check('unknown cases cannot be opened', codeOf(await stranger.json('/api/room', { body: { mode: 'detective', caseId: 'nope', hostName: '' } })) === '409 not_available' && codeOf(await stranger.json('/api/room', { body: { mode: 'detective' } })) === '400 bad_request');

  const visits = (await flood(125, () => player.act(visit('sc_1')))).map(codeOf);
  check('a flood of actions is stopped', visits.includes('429 rate_limited') && visits.includes('noop'));
  const opener = new Device();
  const rooms = (await flood(75, () => opener.json('/api/room', { body: { mode: 'detective', caseId: 'nope', hostName: '' } }))).map(codeOf);
  check('so is a flood of new rooms', rooms.filter(code => code === '409 not_available').length === 60 && rooms.at(-1) === '429 rate_limited', rooms.at(-1));
  const joins = [];
  for (let i = 0; i < 6; i += 1) {
    stranger.cookies.clear();
    joins.push((await stranger.join(player)).status);
  }
  check('and one of new seats', joins.join() === '200,200,200,200,200,429', joins.join());
}

async function seatCookies() {
  const device = await new Device().open();
  const seat = headers => headers.getSetCookie().find(line => line.startsWith('mm_auth_')) ?? '';
  const state = `/api/room/${device.roomId}/state`;
  const plain = await device.json(state);
  check('fetching the state renews the seat for 180 days', seat(plain.headers).includes(`Max-Age=${180 * 24 * 60 * 60}`) && seat(plain.headers).includes('HttpOnly') && plain.headers.get('cache-control').includes('no-store'));
  check('on http the cookie is not Secure, behind https it is', !seat(plain.headers).includes('Secure') && seat((await device.json(state, { headers: { 'x-forwarded-proto': 'https' } })).headers).includes('; Secure'));

  device.cookies.set('mm_auth_gone', 'player.forged');
  const catalogue = await device.json('/api/cases');
  check('the list of cases is never cached', catalogue.headers.get('cache-control').includes('no-store'));
  check('it leads back to the open room', catalogue.data.find(entry => entry.id === 'mini-case').games?.[0].code === device.code);
  check('and clears seats that no longer exist', !device.cookies.has('mm_auth_gone') && device.cookies.size === 1);
}

async function freeQuestions() {
  const player = await newRoom(...start, visit('sc_1'), inspect('hs_101'), meet('ch_a'));
  if ((await player.view()).llm === 'live') {
    const codes = (await Promise.all(['你好', '你在听吗'].map(text => player.ask({ characterId: 'ch_a', text })))).map(({ code }) => code ?? 'answered');
    return check('while the model is thinking there is no second question', codes.sort().join() === 'answered,rate_limited', codes);
  }
  const unknown = await player.ask({ characterId: 'ch_a', text: '今天天气不错吧' });
  const { type, entry, view } = unknown.events[0] ?? {};
  check('an unknown question gets a prepared excuse', unknown.events.length === 1 && type === 'done' && entry.improvised && miniCase.characters[0].deflections.some(line => line.text === entry.text));
  check('it is kept in the conversation', view?.suspects[0].thread.some(line => line.id === entry.id));
  check('fillers surround it, nothing follows', /^: \.\n\ndata: .+\n\n: \.\n\n$/.test(unknown.text));
  const known = (await player.ask({ characterId: 'ch_a', text: '你最后看见盒子是什么时候' })).events;
  check('a question the script knows is answered by the script', known.length === 1 && known[0].type === 'authored' && known[0].topicId === 'tp_02' && known[0].response.outcome.gained[0]?.id === 'st_02');
  const refused = await Promise.all([{ characterId: 'ch_b', text: '你好' }, { characterId: 'ch_a', text: '', cardId: 'ev_08' }, { characterId: 'ch_a', text: '长'.repeat(201) }].map(question => player.ask(question)));
  check('step 0 refuses strangers, cards not held and essays', refused.map(({ status, code }) => `${status} ${code}`).join() === '409 not_available,409 not_available,400 bad_request', refused.map(reply => reply.code));
}

/** The event streams of both modes. */
async function streams() {
  const [detective, classic] = await Promise.all([new Device().open(), new Device().openClassic()]);
  const [guest, classicGuest] = await Promise.all([detective, classic].map(async host => {
    await host.listen();
    const device = new Device();
    await device.join(host);
    return device.listen();
  }));
  await detective.kick((await guest.self()).publicId);
  await classic.kick((await classicGuest.send('state')).data.you.publicId);
  const ended = await Promise.all([guest, classicGuest].map(({ reading }) => Promise.race([reading.then(() => 'ended'), wait(1000)])));
  check('the stream of a removed player ends with the seat', ended.join() === 'ended,ended', ended.join());
  const revs = [(await detective.view()).rev, (await classic.send('state')).data.room.rev];
  const pings = await Promise.all([detective, classic].map(host => host.hears(event => event.type === 'ping', 22_000)));
  check('every 20 seconds a stream tells the revision', pings.map(ping => ping?.rev).join() === revs.join(), pings);
  await Promise.all([detective, classic].map(host => host.sayHere(false)));
  const away = await Promise.all([detective, classic].map(({ reading }) => Promise.race([reading.then(() => 'ended'), wait(1000)])));
  check('and it ends when the page says that it is put away', away.join() === 'ended,ended', away.join());
}

// ───────────────────────── secrets ─────────────────────────

const chinese = value => (typeof value === 'string' ? (/\p{Script=Han}/u.test(value) ? [value] : []) : Object.values(value ?? {}).flatMap(chinese));

/** Before anything was found, only what the briefing and the prologue say and the names on the map may be known. */
async function nothingIsKnownInAdvance() {
  const { assistant, victim, publicFacts, publicTimeline, prologue, characters, scenes, ...rest } = miniCase;
  const open = JSON.stringify([
    rest.title, rest.subtitle, rest.era, rest.place, victim, publicFacts, publicTimeline, prologue, assistant.name, assistant.intro, assistant.banter,
    characters.map(({ name, title, intro }) => [name, title, intro]), scenes.filter(scene => scene.act === 1).map(({ name, lockedHint }) => [name, lockedHint]),
  ]);
  const later = chinese([characters, scenes, assistant.tips, rest]).filter(text => !open.includes(text));
  const player = await newRoom(...start);
  const seen = JSON.stringify(await player.view());
  const found = later.filter(text => seen.includes(text));
  check('at the start of the search nothing is given away', later.length > 200 && !found.length, found.slice(0, 5));
}

function nothingLeaked() {
  const never = chinese(miniCase.characters.map(person => [
    person.personality, person.speakingStyle, person.knowledge, person.hides, person.privateScript, person.secrets, person.objectives, person.alibi.claimed,
    person.relationships.map(relation => relation.privateRelation),
  ]));
  const inTheEnd = chinese([miniCase.characters.map(person => person.alibi.truth), miniCase.truthReplay]);
  const fields = /"(isCulprit|correct|proofs|brokenBy|requires|gives|unlocked|caseState|caseReplies|deflections|keywords|privateScript|hides|players|hostPlayerId|ownerPlayerId|removedPlayerIds|hasActed|again|voteReasons)":/;
  const search = (name, test) => {
    const hit = received.find(test);
    check(name, !hit, hit?.path);
  };
  search('no reply contains what only the server may know', ({ text }) => never.some(secret => text.includes(secret)) || fields.test(text));
  search('the truth is only told when it is out', ({ text }) => !text.includes('"truth":{') && inTheEnd.some(secret => text.includes(secret)));
  // No names of phases or fields, except where the player has to look for them in a scenario file.
  const explained = ({ error, code, issues = [], ...rest }) => /^\P{L}*(\p{Script=Han}\P{L}*)+$/u.test(error) && issues.every(({ message }) => /\p{Script=Han}/u.test(message))
    && Boolean(code) && !Object.keys(rest).length;
  search('every refusal comes with a code and an explanation in Chinese', ({ status, text }) => status >= 400 && !explained(JSON.parse(text)));
  const secretIds = Device.all.flatMap(({ secretId }) => secretId ?? []);
  check('every seat has a secret id', secretIds.length > 20, secretIds.length);
  search('which no reply mentions', ({ text }) => secretIds.some(id => text.includes(id)));
}

const started = Date.now();
const parts = [
  twoPlayersSolveTheCase, otherEndings, nothingHappensTwice, optionsGoByOtherNames, aFullRoom, theHostLeaves, oneMoreGame, aSuspectLeaves, theTwoModesStayApart, classicBodies, classicRefusals,
  theCountIsFinal, privateQuestions, refusals, seatCookies, freeQuestions, streams, nothingIsKnownInAdvance,
];
await Promise.all(parts.map(part => part().catch(error => failures.push(`${part.name} broke off: ${error.stack} ${error.cause?.code ?? ''}`))));
nothingLeaked();
for (const failure of failures) console.log(`✗ ${failure}`);
console.log(`api: ${passed} passed, ${failures.length} failed, ${received.length} replies, ${((Date.now() - started) / 1000).toFixed(1)} s`);
if (failures.length) process.exitCode = 1;
