// Detective rooms from the inside: seats, hosts, actions and what is announced about them.

import { GRACE_MS, codeOf, newRequestId, playAll, wait } from './room-setup.ts';

import type { CaseAction, CaseChangedEvent } from '@/types/case';
import type { Room } from '@/types/game';

import { listCases } from '../lib/cases/registry.ts';
import * as rooms from '../lib/cases/room-case.ts';
import { subscribe } from '../lib/realtime/room-bus.ts';
import type { RoomEvent } from '../lib/realtime/room-bus.ts';
import { settleHost } from '../lib/room/host.ts';
import { connect, disconnect, reviewAbsent } from '../lib/room/presence.ts';
import { sitDown } from '../lib/room/seats.ts';
import { classicScenarios } from '../lib/scenarios/registry.ts';
import { createRoom, getRoom, updateRoom } from '../lib/store/rooms.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, RIGHT, WIN, ask, confront, inspect, meet, start, visit } from './support/game.ts';

const { listCaseCards, openCaseRoom, playAction, projectRoomCase, viewCaseRoom } = rooms;
const WRONG: CaseAction = { type: 'accuse', culpritId: 'ch_a', methodId: 'c', motiveId: 'a' };

const open = (): Room => openCaseRoom('mini-case', '甲');
/** Takes a seat and, like a real page, opens the event stream. */
function join(room: Room, name: string): string {
  const { player } = sitDown(room.id, name);
  connect(room.id, player.id);
  return player.id;
}
const play = (room: Room, playerId: string, action: CaseAction, requestId = newRequestId()) => playAction(room.id, playerId, { requestId, action });
const tried = (...step: Parameters<typeof play>): string => codeOf(() => play(...step));
const stored = (room: Room): Room => getRoom(room.id)!;
const hostOf = (room: Room): string => stored(room).hostPlayerId;
const publicId = (room: Room, playerId: string): string => stored(room).players.find(player => player.id === playerId)!.publicId;

/** What everybody in the room hears while `step` runs. */
function heard(room: Room, step: () => void): RoomEvent[] {
  const events: RoomEvent[] = [];
  const stop = subscribe(room.id, event => events.push(event));
  step();
  stop();
  return events;
}
const changes = (events: RoomEvent[]): CaseChangedEvent[] => events.filter(event => event.type === 'case_changed');

console.log('Opening and joining:');
{
  check('an unknown case cannot be opened', codeOf(() => openCaseRoom('nope', '甲')) === 'not_available');
  const room = open();
  const view = projectRoomCase(room, room.hostPlayerId)!;
  check('the first view shows the briefing and one host', view.stage === 'briefing' && view.code === room.code && view.detectives.length === 1 && view.detectives[0].isHost && view.detectives[0].isSelf && view.detectives[0].connected);
  check('nobody without a seat gets a view', projectRoomCase(room, 'stranger') === null && viewCaseRoom('nope', room.hostPlayerId) === null);

  connect(room.id, room.hostPlayerId);
  playAll(rooms, room, room.hostPlayerId, start);
  let second = '';
  const events = heard(room, () => { second = join(room, ''); });
  const after = projectRoomCase(stored(room), second)!;
  check('somebody can join in the middle of a case', after.stage === 'act1' && after.detectives.map(person => person.name).join() === '甲,侦探1' && hostOf(room) === room.hostPlayerId);
  check('that is logged and announced', after.log.at(-1)?.kind === 'join' && changes(events)[0].kind === 'join' && changes(events)[0].byPublicId === publicId(room, second));
  const everybody = JSON.stringify([after, events]);
  check('player ids never leave the server', !stored(room).players.some(player => everybody.includes(player.id)));

  const third = join(room, '丙');
  const fourth = sitDown(room.id, '丁').player.id;
  check('a player whose page is not open yet does not count as connected', projectRoomCase(stored(room), third)!.detectives.map(person => person.connected).join() === 'true,true,true,false');
  connect(room.id, fourth);
  check('a fifth player finds the room full', codeOf(() => sitDown(room.id, '戊')) === 'not_available' && rooms.caseRoomInfo(stored(room)).playerCount === 4);
  check('and is told how far the others are', rooms.caseRoomInfo(stored(room)).stage === stored(room).caseState!.stage);
  disconnect(room.id, third);
  check('seats of players who left do not count', codeOf(() => sitDown(room.id, '戊')) === 'ok' && stored(room).players.length === 5);

  const popular = open();
  const guests = Array.from({ length: 10 }, (_, i) => sitDown(popular.id, `客${i}`).player.id);
  check('beyond eight seats the oldest guests make room, never the owner', stored(popular).players.map(player => player.id).join() === [popular.ownerPlayerId, ...guests.slice(3)].join());
}

console.log('The host:');
{
  const room = open();
  const owner = room.hostPlayerId;
  connect(room.id, owner);
  connect(room.id, owner);
  const absent = join(room, '乙');
  disconnect(room.id, absent);
  const second = join(room, '丙');
  await wait(GRACE_MS + 200);
  check('one of two tabs may close', heard(room, () => disconnect(room.id, owner)).length === 0);
  const leaving = heard(room, () => disconnect(room.id, owner));
  check('leaving is announced', leaving[0].type === 'presence' && changes(leaving).length === 1 && !projectRoomCase(stored(room), second)!.detectives[0].connected);
  check('a short absence changes nothing', viewCaseRoom(room.id, second)!.detectives[0].isHost && tried(room, second, { type: 'begin' }) === 'host_only');
  const events: RoomEvent[] = [];
  const stop = subscribe(room.id, event => events.push(event));
  await wait(GRACE_MS + 200);
  stop();
  check('a longer one hands the role to somebody who is there', hostOf(room) === second && events.some(event => event.type === 'host_change' && event.hostPublicId === publicId(room, second)) && changes(events).length === 1);
  check('the stand-in can move the case on', tried(room, second, { type: 'begin' }) === 'ok');
  const back = heard(room, () => connect(room.id, owner));
  check('the owner takes the role back on return', hostOf(room) === owner && back.some(event => event.type === 'host_change') && stored(room).players.filter(player => player.isHost).length === 1);
  check('and the stand-in loses it', tried(room, second, { type: 'advance', from: 'prologue' }) === 'host_only');

  // The timer is lost when the server restarts: the next request has to notice.
  const longGone = (playerId: string): void => {
    disconnect(room.id, playerId);
    updateRoom(room.id, current => ({ ...current, players: current.players.map(player => (player.id === playerId ? { ...player, disconnectedAt: 1 } : player)) }));
  };
  longGone(owner);
  check('fetching the state notices an absent host', viewCaseRoom(room.id, second)!.detectives.find(({ isSelf }) => isSelf)!.isHost);
  connect(room.id, owner);
  longGone(owner);
  check('so does an action, before it asks for the host', tried(room, second, { type: 'advance', from: 'prologue' }) === 'ok');
  disconnect(room.id, second);
  check('somebody at the door hears that the host has only just left', rooms.caseRoomInfo(stored(room)).led);
  longGone(second);
  check('with nobody there the role stays where it is', reviewAbsent(room.id)!.hostPlayerId === second);
  check('but whoever comes in will have it', !rooms.caseRoomInfo(stored(room)).led);

  const alone = join(room, '丁');
  check('whoever joins an empty room is its host at once', hostOf(room) === alone);
  connect(room.id, owner);
  check('until the owner returns', hostOf(room) === owner);

  const unseen: Room = { ...room, players: stored(room).players.map(player => ({ ...player, id: `${player.id}!`, disconnectedAt: undefined })), hostPlayerId: `${owner}!` };
  connect(unseen.id, `${second}!`);
  const started = Math.max(performance.timeOrigin, unseen.players[0].joinedAt);
  check('a host nobody saw leaving is missed from the start of the server on', settleHost(unseen, started + GRACE_MS - 1) === unseen && settleHost(unseen, started + GRACE_MS).hostPlayerId === `${second}!`);
}

console.log('Actions:');
{
  const room = open();
  const host = room.hostPlayerId;
  connect(room.id, host);
  const second = join(room, '乙');
  check('without a seat nothing can be done', tried(room, 'stranger', visit('sc_1')) === 'unauthenticated');

  const requestId = newRequestId();
  let rev = stored(room).rev!;
  const events = heard(room, () => {
    const first = play(room, host, { type: 'begin' }, requestId);
    check('an action answers with its outcome and the new view', first.outcome.effect === 'stage' && first.view.stage === 'prologue' && first.view.rev === rev + 1);
    const again = play(room, host, { type: 'begin' }, requestId);
    check('a resend gets the first outcome again', JSON.stringify(again.outcome) === JSON.stringify(first.outcome) && again.view.rev === rev + 1);
  });
  check('and is announced only once', changes(events).length === 1 && changes(events)[0].rev === rev + 1 && changes(events)[0].kind === 'stage' && changes(events)[0].byPublicId === publicId(room, host));
  check('the id of a request belongs to its player', tried(room, second, { type: 'hint' }, requestId) !== 'ok');

  playAll(rooms, room, host, [{ type: 'advance', from: 'prologue' }]);
  const hintId = newRequestId();
  const hints = [play(room, second, { type: 'hint' }, hintId), play(room, second, { type: 'hint' }, hintId)];
  check('a hint asked for twice is paid once', stored(room).caseState!.counters.hints === 1 && hints.every(({ outcome }) => outcome.lines.length === 1));

  const kindOf = (playerId: string, action: CaseAction): string => {
    const kinds = changes(heard(room, () => playAll(rooms, room, playerId, [action]))).map(event => event.kind);
    return kinds.join();
  };
  check('every change is announced with its kind', kindOf(host, visit('sc_1')) === 'talk' && kindOf(second, inspect('hs_102')) === 'gain' && kindOf(host, meet('ch_a')) === 'talk'
    && kindOf(second, ask('tp_01')) === 'gain' && kindOf(host, confront('ch_a', 'st_01', 'ev_02')) === 'break');
  check('a repetition is not', kindOf(host, visit('sc_1')) === '');
  rev = stored(room).rev!;
  check('a refused action changes nothing', heard(room, () => { check('and says why', tried(room, host, inspect('hs_401')) === 'not_available' && tried(room, host, inspect('hs_999')) === 'not_available'); }).length === 0 && stored(room).rev === rev);
  playAll(rooms, room, host, Array.from({ length: 60 }, () => visit('sc_1')));
  check('the last 50 replies are kept', stored(room).caseReplies?.length === 50);
  const codes = Array.from({ length: 70 }, () => tried(room, host, visit('sc_1')));
  check('120 actions a minute are enough for anybody', codes.at(-1) === 'rate_limited' && codes[0] === 'ok' && tried(room, second, visit('sc_1')) === 'ok');
}

console.log('The life of a room:');
{
  const refute = (cardId: string, roundId = 'sd_1'): CaseAction => ({ type: 'refute', roundId, cardId });
  const statusAfter = (...actions: CaseAction[]): string => {
    const room = open();
    playAll(rooms, room, room.hostPlayerId, actions);
    return stored(room).status;
  };
  const cold = [RIGHT, refute('ev_01'), refute('ev_03'), refute('ev_04')];
  check('a briefing is a lobby, also after an advance that came too late or too early', statusAfter() === 'lobby' && statusAfter({ type: 'advance', from: 'prologue' }) === 'lobby');
  check('from the prologue to the showdown it is in progress', statusAfter({ type: 'begin' }) === 'in_progress' && statusAfter(...ACT1, ...ACT2, RIGHT) === 'in_progress');
  check('a solved case is finished', statusAfter(...ACT1, ...ACT2, ...WIN) === 'finished');
  const room = open();
  playAll(rooms, room, room.hostPlayerId, [...ACT1, ...ACT2, ...WIN.slice(0, -1)]);
  check('the blow that ends a case is announced as a new stage', changes(heard(room, () => playAll(rooms, room, room.hostPlayerId, WIN.slice(-1)))).map(event => event.kind).join() === 'stage');
  check('a lost one can still be picked up', statusAfter(...ACT1, ...ACT2, WRONG) === 'in_progress' && statusAfter(...ACT1, ...ACT2, ...cold) === 'in_progress' && statusAfter(...ACT1, ...ACT2, ...cold, { type: 'retry' }) === 'in_progress');
  check('until the players ask for the truth', statusAfter(...ACT1, ...ACT2, WRONG, { type: 'reveal' }) === 'finished');
}

console.log('A game that was begun with another version of the case:');
{
  const room = open();
  const { hostPlayerId } = room;
  playAll(rooms, room, hostPlayerId, [...start, visit('sc_1'), inspect('hs_101'), inspect('hs_102'), meet('ch_a'), ask('tp_01')]);
  // As if the visitors' book and the first statement had had other ids then.
  updateRoom(room.id, current => ({ ...current, caseState: JSON.parse(JSON.stringify(current.caseState).replaceAll('"ev_02"', '"ev_92"').replaceAll('"st_01"', '"st_91"')) }));
  const { evidence, statements } = viewCaseRoom(room.id, hostPlayerId)!;
  check('the players have what they would have today', [...evidence, ...statements].map(({ id }) => id).join() === 'ev_01,ev_02,st_01');
  check('they get hints and can go on', [{ type: 'hint' } as const, confront('ch_a', 'st_01', 'ev_02'), visit('sc_3')].every(action => tried(room, hostPlayerId, action) === 'ok'));
}

console.log('The home screen:');
{
  const [given, solved, older, newer] = [open(), open(), open(), open()];
  const steps: [Room, CaseAction[]][] = [
    [solved, [...ACT1, ...ACT2, ...WIN]], [older, start], [newer, [{ type: 'begin' }]], [given, [...ACT1, ...ACT2, WRONG, { type: 'reveal' }]],
  ];
  for (const [room, actions] of steps) {
    playAll(rooms, room, room.hostPlayerId, actions);
    await wait(5);
  }
  const seat = (room: Room) => ({ roomId: room.id, playerId: room.hostPlayerId });
  const { cards, gone } = listCaseCards([seat(given), seat(solved), seat(older), seat(newer), { roomId: 'deleted', playerId: 'x' }, { roomId: older.id, playerId: 'kicked' }, { roomId: newer.id, playerId: null }]);
  const card = cards.find(entry => entry.id === 'mini-case')!;
  const { games = [] } = card;
  const inOrder = [given, newer, older, solved];
  check('every game of this browser is listed, the newest first', games.map(({ code }) => code).join() === inOrder.map(({ code }) => code).join());
  check('each with where it was left', games.map(game => game.mode === 'detective' && game.stage).join() === 'epilogue,prologue,act1,epilogue');
  check('those that are over with their rank', games.map(game => `${game.finished} ${game.mode === 'detective' && game.rank}`).join() === 'true C,false undefined,false undefined,true S');
  check('nothing else is said about them', new Set(games.flatMap(game => Object.keys(game))).size === 7);
  check('the best result is shown', card.bestRank === 'S');
  check('seats without a room or a player are reported', gone.join() === ['deleted', older.id, newer.id].join());
  const fresh = listCaseCards([]).cards.find(entry => entry.id === 'mini-case')!;
  check('a new browser sees the bare card', fresh.title === card.title && fresh.games === undefined && fresh.bestRank === undefined);

  // The development case is a tutorial, and those are not played as one of the suspects.
  const [scenario] = classicScenarios(listCases());
  const cardWith = (room: Room) => listCaseCards([seat(room)]).cards.find(entry => entry.id === scenario.id)!;
  const classic = createRoom({ scenarioId: scenario.id, hostName: '甲' });
  const classicGame = () => cardWith(classic).games?.[0];
  const phaseOf = (game = classicGame()) => game?.mode === 'classic' && `${game.phase} ${game.finished}`;
  check('a classic game is listed with its phase', classicGame()?.code === classic.code && phaseOf() === 'LOBBY false');
  const flowOf = (game = classicGame()) => (game?.mode === 'classic' ? game.phaseSequence : []);
  check('and with its flow, on which the names of the phases depend', flowOf().join() === classic.phaseSequence!.join());
  const characterControl = Object.fromEntries(scenario.characters.map(({ id }) => [id, { kind: 'npc' as const }]));
  updateRoom(classic.id, current => ({ ...current, status: 'finished', currentPhase: 'REVEAL', characterControl }));
  check('also when it is over, and has no rank', phaseOf() === 'REVEAL true' && cardWith(classic).bestRank === undefined);
  const outlived = createRoom({ scenarioId: scenario.id, hostName: '甲' });
  updateRoom(outlived.id, current => ({ ...current, status: 'in_progress', characterControl: { somebody: { kind: 'npc' } } }));
  check('there is no way back to a room that has outlived its case', cardWith(outlived).games === undefined);

  const [first, second] = ['甲', '乙'].map(title => createRoom({ scenarioId: scenario.id, hostName: '甲', customScenario: { ...scenario, title } }));
  updateRoom(first.id, current => ({ ...current, updatedAt: Date.now() + 1000 }));
  const { cards: shelf } = listCaseCards([seat(first), seat(second), seat(classic)]);
  const sheets = shelf.filter(({ loose }) => loose);
  check('every game with a script of somebody\'s own is a loose sheet', sheets.map(({ id, title, games }) => `${id} ${title} ${games?.length}`).join() === `${first.id} 甲 1,${second.id} 乙 1`);
  check('after all the volumes', shelf.slice(-2).every(({ loose }) => loose) && shelf.length === listCases().length + 2);
  check('a volume does not count them, even if they have its id', shelf.find(({ id }) => id === scenario.id)?.games?.map(({ code }) => code).join() === classic.code);
  const secrets = [scenario.case.truth, scenario.case.motive, ...scenario.characters.flatMap(({ privateScript, alibi }) => [privateScript, alibi.truth])];
  check('and nobody reads the solution off a sheet', secrets.every(secret => secret && !JSON.stringify(sheets).includes(JSON.stringify(secret).slice(1, -1))) && !/isKiller|privateScript|objectives/.test(JSON.stringify(sheets)));
}

finish();
