// Who is in a room, as far as the open event streams tell, and what happens to whoever stays away. Several tabs, or a
// reconnect that overlaps the old stream, count as one presence: only the first stream to open and the last one to close
// change anything.

import type { Player, Room } from '@/types/game';

import { reclaimSeat, replacePlayers } from '../game-engine/room-engine.ts';
import { isOnline, markConnected, markDisconnected, publish } from '../realtime/room-bus.ts';
import { getRoomScenario } from '../scenarios/registry.ts';
import { changeRoom } from '../store/rooms.ts';
import { roomMode } from './access.ts';
import { GRACE_MS, announce, announceHost, isGone, publicIdOf, settleHost } from './host.ts';

type Seen = Pick<Player, 'connected' | 'disconnectedAt' | 'lastSeenAt'>;

const withPresence = (room: Room, playerId: string, seen: Seen): Room => ({
  ...room,
  players: room.players.map(player => (player.id === playerId ? { ...player, ...seen } : player)),
});

const isMember = (room: Room, playerId: string): boolean => room.players.some(player => player.id === playerId);

export function connect(roomId: string, playerId: string): void {
  if (!markConnected(roomId, playerId).firstConnection) {
    return;
  }
  const now = Date.now();
  const change = changeRoom(roomId, room => {
    if (!isMember(room, playerId)) {
      return { next: null };
    }
    const present = withPresence(room, playerId, { connected: true, disconnectedAt: undefined, lastSeenAt: now });
    return { next: replaceAbsent(reclaimSeat(present, playerId), now) };
  });
  if (!change || change.room === change.before) {
    return;
  }
  publish(roomId, { type: 'presence', publicId: publicIdOf(change.room, playerId), connected: true });
  tellEverybody(change, playerId);
  // After a restart nobody has seen the others leave, so no timer is running for them.
  reviewLater(roomId);
}

export function disconnect(roomId: string, playerId: string): void {
  if (!markDisconnected(roomId, playerId).lastConnection) {
    return;
  }
  const now = Date.now();
  const change = changeRoom(roomId, room => ({
    next: isMember(room, playerId) ? withPresence(room, playerId, { connected: false, disconnectedAt: now, lastSeenAt: now }) : null,
  }));
  if (!change || change.room === change.before) {
    return;
  }
  publish(roomId, { type: 'presence', publicId: publicIdOf(change.room, playerId), connected: false });
  tellEverybody(change, playerId);
  reviewLater(roomId);
}

/** Replaces whoever has been away for too long, tells everybody about it, and returns the room as it is now. */
export function reviewAbsent(roomId: string): Room | undefined {
  const change = changeRoom(roomId, room => {
    const settled = replaceAbsent(room, Date.now());
    return { next: settled === room ? null : settled };
  });
  if (change && change.room !== change.before) {
    tellEverybody(change, change.room.hostPlayerId);
  }
  return change?.room;
}

/** Timers may fire a moment early, hence the margin. */
function reviewLater(roomId: string): void {
  setTimeout(() => reviewAbsent(roomId), GRACE_MS + 100).unref();
}

/** The room with a host who is there. In a classic game NPCs take over the characters as well, for those who play on. */
function replaceAbsent(room: Room, now: number): Room {
  const settled = settleHost(room, now);
  const scenario = roomMode(room) === 'classic' && room.status === 'in_progress' ? getRoomScenario(room) : undefined;
  const isEmpty = !room.players.some(player => isOnline(room.id, player.id));
  return !scenario || isEmpty ? settled : replacePlayers(settled, scenario, player => isGone(settled, player, now));
}

function tellEverybody(change: { before: Room; room: Room }, byPlayerId: string): void {
  if (roomMode(change.room) === 'detective') {
    announce(change, byPlayerId);
    return;
  }
  announceHost(change);
  if (change.room.characterControl !== change.before.characterControl) {
    publish(change.room.id, { type: 'room_state' });
  }
}
