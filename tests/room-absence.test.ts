// Classic rooms whose players come and go: who runs the room, and who plays the characters meanwhile. The same for
// detective rooms is in room-case.test.ts.

import { GRACE_MS, wait } from './room-setup.ts';

import type { Room } from '@/types/game';

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { startGame } from '../lib/game-engine/room-engine.ts';
import { subscribe } from '../lib/realtime/room-bus.ts';
import type { RoomEvent } from '../lib/realtime/room-bus.ts';
import { connect, disconnect, reviewAbsent } from '../lib/room/presence.ts';
import { createRoom, getRoom, newPlayer, updateRoom } from '../lib/store/rooms.ts';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

const scenario = toScenario(miniCase, miniAssets);
const TIMEOUT = GRACE_MS + 200;

const stored = (room: Room): Room => getRoom(room.id)!;
const hostOf = (room: Room): string => stored(room).hostPlayerId;
const seatOf = (room: Room, playerId: string): string => stored(room).players.find(player => player.id === playerId)!.assignedCharacterId!;
const playedBy = (room: Room, characterId: string): string => {
  const control = stored(room).characterControl[characterId];
  return control.kind === 'human' ? control.playerId : 'npc';
};

/** A room with three players at the table. */
function table(): { room: Room; owner: string; second: string; third: string } {
  const room = createRoom({ scenarioId: scenario.id, hostName: '甲', customScenario: scenario });
  const [second, third] = ['乙', '丙'].map(name => newPlayer(name, false));
  updateRoom(room.id, current => ({ ...current, players: [...current.players, second, third] }));
  for (const { id } of stored(room).players) connect(room.id, id);
  return { room, owner: room.hostPlayerId, second: second.id, third: third.id };
}
const start = (room: Room): void => void updateRoom(room.id, current => startGame(current, scenario, Date.now()));

/** What everybody in the room hears while `step` runs. */
async function heard(room: Room, step: () => Promise<void>): Promise<RoomEvent[]> {
  const events: RoomEvent[] = [];
  const stop = subscribe(room.id, event => events.push(event));
  await step();
  stop();
  return events;
}
const kinds = (events: RoomEvent[]): string => events.map(event => event.type).join();

console.log('In the lobby:');
{
  const { room, owner, second } = table();
  const events = await heard(room, async () => {
    disconnect(room.id, owner);
    check('a host who has only just left is waited for', reviewAbsent(room.id)!.hostPlayerId === owner);
    await wait(TIMEOUT);
  });
  check('without anybody doing anything, the next player becomes the host', hostOf(room) === second && kinds(events) === 'presence,host_change');
  connect(room.id, owner);
  check('until the owner returns', hostOf(room) === owner && stored(room).players.filter(player => player.isHost).length === 1);
}

console.log('At the start:');
{
  const { room, second, third } = table();
  disconnect(room.id, second);
  await wait(TIMEOUT);
  start(room);
  reviewAbsent(room.id);
  check('nobody waits again for a player who has left the lobby', playedBy(room, seatOf(room, second)) === 'npc' && playedBy(room, seatOf(room, third)) === third);
}

console.log('In the middle of the game:');
{
  const { room, owner, second, third } = table();
  start(room);
  const [ownersPart, secondsPart] = [owner, second].map(id => seatOf(room, id));
  const events = await heard(room, async () => {
    disconnect(room.id, owner);
    await wait(TIMEOUT);
  });
  check('somebody else leads on while the others are still reading', stored(room).currentPhase === 'READING' && hostOf(room) === second);
  check('and an NPC plays the character of the absent player', playedBy(room, ownersPart) === 'npc' && kinds(events) === 'presence,host_change,room_state');
  check('the others keep theirs', playedBy(room, secondsPart) === second && playedBy(room, seatOf(room, third)) === third);

  const back = await heard(room, async () => connect(room.id, owner));
  check('whoever returns is given both back', playedBy(room, ownersPart) === owner && hostOf(room) === owner && kinds(back) === 'presence,host_change,room_state');
  await heard(room, async () => { await wait(TIMEOUT); });
  check('and keeps them', playedBy(room, ownersPart) === owner && hostOf(room) === owner);
}

console.log('With nobody left:');
{
  const { room, owner, second, third } = table();
  start(room);
  for (const id of [owner, second, third]) disconnect(room.id, id);
  await wait(TIMEOUT);
  check('everything stays as it is', hostOf(room) === owner && stored(room).players.every(({ id }) => playedBy(room, seatOf(room, id)) === id));
  connect(room.id, third);
  check('the first to return leads on, among NPCs', hostOf(room) === third && playedBy(room, seatOf(room, third)) === third && playedBy(room, seatOf(room, owner)) === 'npc');
}

console.log('After the end:');
{
  const { room, owner, second } = table();
  start(room);
  updateRoom(room.id, current => ({ ...current, status: 'finished', currentPhase: 'REVEAL' }));
  disconnect(room.id, second);
  await wait(TIMEOUT);
  check('nobody has to be replaced any more', playedBy(room, seatOf(room, second)) === second && hostOf(room) === owner);
}

finish();
