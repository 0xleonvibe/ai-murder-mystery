// 再来一局: the game after this one. Whoever asks first opens the room for it, and the others get a seat there under the
// name they have, so that nobody ends up in a room of their own by accident. The finished room remembers both.

import type { Room } from '@/types/game';

import { createCaseState } from '../case-engine/index.ts';
import { flowOf } from '../game-engine/flow.ts';
import { changeRoom, createRoom, getRoom } from '../store/rooms.ts';
import { Refusal, roomNotFound, seatLost } from './errors.ts';
import { hasSeat, sitDown, tell, wasRemoved } from './seats.ts';

interface Seat {
  room: Room;
  playerId: string;
}

/** The next game, as long as this player can get into it. */
function nextFor({ again }: Room, playerId: string): Room | undefined {
  if (!again) return undefined;
  const next = getRoom(again.roomId);
  if (!next || next.status === 'finished') return undefined;
  const seat = again.seats[playerId];
  if (!next.players.some(({ id }) => id === seat)) return hasSeat(next) && !wasRemoved(next, seat) ? next : undefined;
  // Another game starts at the beginning. Whoever has opened this one gets a new one as soon as it is under way.
  return seat === next.ownerPlayerId && next.status !== 'lobby' ? undefined : next;
}

/** Who has opened the next game, unless it was this player. */
export function nextGameBy(room: Room, playerId: string): string | undefined {
  const next = nextFor(room, playerId);
  if (!next || room.again?.seats[playerId] === next.ownerPlayerId) return undefined;
  return next.players.find(({ id }) => id === next.ownerPlayerId)?.name;
}

/** The seat of a player in the next game. `follow`: only in one that somebody has opened, as the player was told. */
export function playAgain(roomId: string, playerId: string, follow = false): Seat {
  const change = changeRoom<Seat>(roomId, room => {
    const player = room.players.find(({ id }) => id === playerId);
    if (!player) throw seatLost();
    if (room.status !== 'finished') throw new Refusal('wrong_stage', '这一局还没结束。');
    const next = nextFor(room, playerId);
    if (!next && follow) throw new Refusal('not_available', '那一局已经进不去了，可以自己另开一局。');
    const seats = next && room.again ? room.again.seats : {};
    if (next?.players.some(({ id }) => id === seats[playerId])) return { next: null, result: { room: next, playerId: seats[playerId] } };
    const seat = next ? joinGame(next, player.name) : openGame(room, player.name);
    return { next: { ...room, again: { roomId: seat.room.id, seats: { ...seats, [playerId]: seat.playerId } } }, result: seat };
  });
  if (!change?.result) throw roomNotFound();
  if (change.room !== change.before) tell(change, playerId);
  return change.result;
}

function joinGame({ id }: Room, name: string): Seat {
  const { room, player } = sitDown(id, name);
  return { room, playerId: player.id };
}

/** The same story, by the same rules. */
function openGame({ scenarioId, caseState, customScenario, autoAdvance, phaseSequence }: Room, hostName: string): Seat {
  const room = createRoom({
    scenarioId, hostName, customScenario, autoAdvance, flowId: flowOf(phaseSequence), caseState: caseState && createCaseState(),
  });
  return { room, playerId: room.hostPlayerId };
}
