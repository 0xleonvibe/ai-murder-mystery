// Who has to leave a room, and whether they may come back. The same in both modes, but for the moment.

import { GRACE_MS, codeOf, newRequestId, playAll, wait } from './room-setup.ts';

import type { Room } from '@/types/game';

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import * as rooms from '../lib/cases/room-case.ts';
import { startGame } from '../lib/game-engine/room-engine.ts';
import { PEN_NAMES } from '../lib/pen-names.ts';
import { subscribe } from '../lib/realtime/room-bus.ts';
import { connect, disconnect } from '../lib/room/presence.ts';
import { removePlayer, sitDown } from '../lib/room/seats.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { createRoom, getRoom, updateRoom } from '../lib/store/rooms.ts';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { meet, start, visit } from './support/game.ts';

const { listCaseCards, openCaseRoom, projectRoomCase, viewCaseRoom } = rooms;
const scenario = toScenario(miniCase, miniAssets);

const stored = (room: Room): Room => getRoom(room.id)!;
const publicId = (room: Room, playerId: string): string => stored(room).players.find(player => player.id === playerId)!.publicId;

/** A player with the room open on two devices. `heard` is what arrives there, `end` when a stream is closed by the server. */
function visitor(room: Room, playerId: string): { heard: string[]; leave: () => void } {
  const heard: string[] = [];
  const streams = ['1', '2'].map(tab => {
    connect(room.id, playerId);
    const hangUp = subscribe(room.id, ({ type }) => { if (type === 'case_changed' || type === 'room_state') heard.push(`${tab} news`); }, { playerId, end: () => { heard.push(`${tab} end`); close(); } });
    const close = (): void => { hangUp(); disconnect(room.id, playerId); };
    return close;
  });
  return { heard, leave: () => streams.forEach(close => close()) };
}

const detective = (): Room => {
  const room = openCaseRoom('mini-case', '甲');
  playAll(rooms, room, room.hostPlayerId, start);
  return stored(room);
};
const classic = (): Room => createRoom({ scenarioId: scenario.id, hostName: '甲', customScenario: scenario });

for (const [mode, open] of [['detective', detective], ['classic', classic]] as const) {
  console.log(`In a ${mode} room:`);
  const room = open();
  const owner = room.hostPlayerId;
  connect(room.id, owner);
  const [second, third] = ['乙', '丙'].map(name => sitDown(room.id, name).player.id);
  const [listening, other] = [visitor(room, second), visitor(room, third)];
  for (const { heard } of [listening, other]) heard.length = 0;
  const seat = publicId(room, second);

  check('only the host can send somebody away', codeOf(() => removePlayer(room.id, second, publicId(room, third))) === 'host_only');
  check('not themselves, and not strangers', codeOf(() => removePlayer(room.id, owner, publicId(room, owner))) === 'bad_request' && codeOf(() => removePlayer(room.id, owner, 'nobody')) === 'not_available');
  check('nor in a room that does not exist', codeOf(() => removePlayer('nowhere', owner, seat)) === 'not_found');
  check('until then nobody has heard anything', !listening.heard.length && !other.heard.length && stored(room).players.length === 3);

  removePlayer(room.id, owner, seat);
  check('whoever is sent away hears of it, and then nothing more on any device', listening.heard.join() === '1 news,2 news,1 end,2 end', listening.heard.join());
  check('the others go on listening', other.heard.join() === '1 news,2 news' && stored(room).players.map(({ id }) => id).join() === [owner, third].join());
  updateRoom(room.id, current => ({ ...current, status: 'lobby' }));
  removePlayer(room.id, owner, publicId(room, sitDown(room.id, '丁').player.id));
  check('and whatever happens later stays among them', listening.heard.length === 4);

  const before = JSON.stringify(stored(room));
  check('the old seat does not lead back in', codeOf(() => sitDown(room.id, '乙', second)) === 'removed' && JSON.stringify(stored(room)) === before);
  const view = JSON.stringify(mode === 'detective' ? projectRoomCase(stored(room), owner) : projectRoomForPlayer(stored(room), scenario, owner));
  check('the others are not told who is kept out', !view.includes(second) && !view.includes('removedPlayerIds'));
  check('somebody new can take the place', codeOf(() => sitDown(room.id, '戊')) === 'ok');

  other.leave();
  removePlayer(room.id, owner, publicId(room, third));
  check('somebody who was not there has only made room, and may come back', codeOf(() => sitDown(room.id, '丙', third)) === 'ok' && stored(room).players.at(-1)!.name === '丙' && stored(room).players.at(-1)!.id !== third);
}

console.log('On the home screen:');
{
  const room = detective();
  connect(room.id, room.hostPlayerId);
  const [there, away] = ['乙', '丙'].map(name => sitDown(room.id, name).player.id);
  connect(room.id, there);
  for (const playerId of [there, away]) removePlayer(room.id, room.hostPlayerId, publicId(room, playerId));
  const shelf = (playerId: string) => listCaseCards([{ roomId: room.id, playerId }]);
  check('a room that somebody was sent away from is not offered', ![there, away].some(playerId => shelf(playerId).cards.some(card => card.games)));
  check('and the browser does not forget about it', shelf(there).gone.length === 0 && shelf(away).gone.join() === room.id);
}

console.log('The owner:');
{
  const room = detective();
  const owner = room.hostPlayerId;
  connect(room.id, owner);
  disconnect(room.id, owner);
  const friend = sitDown(room.id, '乙').player.id;
  connect(room.id, friend);
  check('who has only just stepped out goes on leading, whoever comes in meanwhile', stored(room).hostPlayerId === owner);
  await wait(GRACE_MS + 200);
  check('until the grace is over', stored(room).hostPlayerId === friend);
}
{
  const room = detective();
  const owner = room.hostPlayerId;
  await wait(GRACE_MS + 50);
  const heir = sitDown(room.id, '丙').player.id;
  connect(room.id, heir);
  check('whoever joins a room without anybody is the host at once', stored(room).hostPlayerId === heir);
  removePlayer(room.id, heir, publicId(room, owner));
  connect(room.id, owner);
  await wait(10);
  check('a new host who removes the owner owns the room', stored(room).ownerPlayerId === heir && stored(room).hostPlayerId === heir && viewCaseRoom(room.id, owner) === null);
}

console.log('Names:');
for (const [mode, open, unnamed] of [['detective', detective, '侦探'], ['classic', classic, '玩家']] as const) {
  const room = open();
  // As many as there are seats at the classic table of the development case, with the one who has opened the room.
  const names = (): string => stored(room).players.map(({ name }) => name).join();
  const come = (name: string): string => {
    const { player } = sitDown(room.id, name);
    connect(room.id, player.id);
    return player.id;
  };
  const leave = (playerId: string): void => removePlayer(room.id, room.hostPlayerId, publicId(room, playerId));
  connect(room.id, room.hostPlayerId);
  const [second, third] = [come('甲'), come('甲')];
  check(`${mode}: whoever has the name of somebody else gets a number`, names() === '甲,甲二,甲三');
  leave(second);
  check(`${mode}: which is given again`, come('甲') !== second && names() === '甲,甲三,甲二');
  leave(third);
  leave(stored(room).players.at(-1)!.id);
  const [first, next] = [come(''), come('')];
  check(`${mode}: those without a name are numbered`, names() === `甲,${unnamed}1,${unnamed}2` && Boolean(next));
  leave(first);
  come('');
  check(`${mode}: with the lowest number that is free`, names() === `甲,${unnamed}2,${unnamed}1`);
}
{
  const room = openCaseRoom('mini-case', '');
  check('also whoever opens the room', stored(room).players[0].name === '侦探1' && sitDown(room.id, '').player.name === '侦探2');
}

console.log('A seat that was left behind in the lobby:');
for (const [mode, open] of [['detective', () => openCaseRoom('mini-case', '甲')], ['classic', classic]] as const) {
  const room = open();
  connect(room.id, room.hostPlayerId);
  const [second, third] = ['乙', '丙'].map(name => sitDown(room.id, name).player.id);
  for (const playerId of [second, third]) connect(room.id, playerId);
  const seats = (): string => stored(room).players.map(({ publicId: id, name }) => `${id} ${name}`).join();
  const before = seats();
  disconnect(room.id, second);
  // First in one browser and then in another one, which most of them do who get the address in a chat.
  const { player } = sitDown(room.id, '乙');
  check(`${mode}: goes to whoever comes in under the same name`, player.id !== second && seats() === before);
  connect(room.id, player.id);
  check(`${mode}: the old browser has none any more, and comes in like anybody else`, !stored(room).players.some(({ id }) => id === second) && codeOf(() => sitDown(room.id, '乙', second)) === (mode === 'classic' ? 'not_available' : 'ok'));
}
{
  const room = openCaseRoom('mini-case', '甲');
  const names = (): string => stored(room).players.map(({ name }) => name).join();
  sitDown(room.id, '甲');
  check('not that of whoever has opened the room', names() === '甲,甲二');
  sitDown(room.id, '甲');
  check('but one with a number', names() === '甲,甲二' && stored(room).players.length === 2);
  sitDown(room.id, PEN_NAMES[0]);
  sitDown(room.id, PEN_NAMES[0]);
  check('nor one with a name that the game has made up, as others get that too', names() === `甲,甲二,${PEN_NAMES[0]},${PEN_NAMES[0]}二`);
  sitDown(room.id, '');
  sitDown(room.id, '');
  check('or that is a number only', names().endsWith('侦探1,侦探2'));
  check('it is not told twice', stored(room).caseState!.log.map(({ text }) => text).filter(text => text.startsWith('甲')).length === 1);
  playAll(rooms, room, room.hostPlayerId, [{ type: 'begin' }]);
  sitDown(room.id, '甲');
  check('and from the start on everybody keeps their seat', names().endsWith(',甲三'));
}

console.log('Whom the players of a case see:');
{
  const room = openCaseRoom('mini-case', '甲');
  const host = room.hostPlayerId;
  connect(room.id, host);
  const [idle, busy, asking, late] = ['乙', '丙', '丁', '戊'].map(name => sitDown(room.id, name).player.id);
  const seen = (by = host): string => projectRoomCase(stored(room), by)!.detectives.map(({ name }) => name).join();
  check('in the lobby everybody, there or not', seen() === '甲,乙,丙,丁,戊');
  for (const playerId of [idle, busy, asking]) connect(room.id, playerId);
  playAll(rooms, room, host, start);
  await wait(GRACE_MS + 50);
  check('later nobody who has never been there', seen() === '甲,乙,丙,丁');
  playAll(rooms, room, busy, [visit('sc_1')]);
  playAll(rooms, room, host, [meet('ch_a')]);
  await rooms.askCase(room.id, asking, { requestId: newRequestId(), characterId: 'ch_a', text: '今天天气怎么样？' })(() => {});
  for (const playerId of [idle, busy, asking]) disconnect(room.id, playerId);
  check('somebody who has only just left may come back at any moment', seen() === '甲,乙,丙,丁');
  await wait(GRACE_MS + 50);
  check('nobody waits for those who have never done anything', seen() === '甲,丙,丁');
  check('they see themselves', seen(late) === '甲,丙,丁,戊');
  connect(room.id, idle);
  check('and are back as soon as they are there', seen() === '甲,乙,丙,丁' && stored(room).players.length === 5);
  const last = sitDown(room.id, '己').player;
  check('so is somebody new, whose page is not open yet', seen().endsWith('己') && projectRoomCase(stored(room), host)!.log.at(-1)!.byPublicId === last.publicId);
}

console.log('Once a classic game has begun:');
{
  const room = classic();
  const [second, third] = ['乙', '丙'].map(name => sitDown(room.id, name).player.id);
  check('there are as many seats as characters', codeOf(() => sitDown(room.id, '丁')) === 'not_available' && stored(room).players.length === scenario.characters.length);
  updateRoom(room.id, current => startGame(current, scenario, 0));
  check('nobody can be sent away, as everybody plays a part', codeOf(() => removePlayer(room.id, room.hostPlayerId, publicId(room, second))) === 'wrong_stage');
  updateRoom(room.id, current => ({ ...current, players: current.players.filter(({ id }) => id !== third) }));
  check('and nobody joins any more', codeOf(() => sitDown(room.id, '丁')) === 'wrong_stage');
}

finish();
