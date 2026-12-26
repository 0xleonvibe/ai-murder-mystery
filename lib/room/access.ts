// The gate in front of every room route: who is asking, does the room exist, is it the right kind of room. Both modes
// share room ids and seat cookies, so a classic route that skipped it would hand out the solution of a detective room.
// It has to run before anything of the script is read. Whoever does not get through is told why by a Refusal.

import type { ZodType } from 'zod';

import type { Player, Room, RoomMode, Scenario } from '@/types/game';

import { getCase } from '../cases/registry.ts';
import { getRoomScenario } from '../scenarios/registry.ts';
import { getRoom } from '../store/rooms.ts';
import { getAuthedPlayerId, withAuthCookie } from './auth.ts';
import { Refusal, roomNotFound, seatLost } from './errors.ts';
import { readBody } from './requests.ts';

interface Seat {
  room: Room;
  player: Player;
}

interface ClassicSeat extends Seat {
  scenario: Scenario;
}

export const roomMode = (room: Room): RoomMode => room.mode ?? 'classic';

/** What a classic room plays. */
export function scenarioOf(room: Room): Scenario {
  const scenario = getRoomScenario(room);
  if (!scenario) throw new Refusal('outdated', '这个案子后来改过，这一局接不上了。重新开一间吧。');
  return scenario;
}

/** Refuses a room that has outlived its case. */
export function requireStory(room: Room): void {
  if (roomMode(room) === 'classic') scenarioOf(room);
  else if (!getCase(room.scenarioId)) throw roomNotFound();
}

/** The requesting player and the room. Leave out `mode` on routes that serve both. */
export function takeSeat(req: Request, roomId: string, mode?: RoomMode): Seat {
  const playerId = getAuthedPlayerId(req, roomId);
  if (!playerId) throw new Refusal('unauthenticated', '你还没有加入这个房间。');
  const room = getRoom(roomId);
  if (!room) throw roomNotFound();
  if (mode && roomMode(room) !== mode) throw new Refusal('wrong_mode', '这个房间玩的是另一种模式。');
  const player = room.players.find(member => member.id === playerId);
  if (!player) throw seatLost();
  requireStory(room);
  return { room, player };
}

export function takeClassicSeat(req: Request, roomId: string): ClassicSeat {
  const seat = takeSeat(req, roomId, 'classic');
  return { ...seat, scenario: scenarioOf(seat.room) };
}

/**
 * The same, with what the player wants. Nothing is read for somebody without a seat. And as a body can take its time to
 * arrive, while the others play on, the room is looked up once more after it.
 */
export async function takeClassicRequest<T>(req: Request, roomId: string, schema: ZodType<T>): Promise<ClassicSeat & { body: T }> {
  takeClassicSeat(req, roomId);
  const body = await readBody(req, schema);
  return { ...takeClassicSeat(req, roomId), body };
}

/** Gives the browser its seat. */
export function seatReply(req: Request, room: Room, playerId: string): Response {
  return withAuthCookie(req, Response.json({ roomId: room.id, code: room.code }), room.id, playerId);
}
