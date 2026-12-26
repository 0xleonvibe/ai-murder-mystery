// Who runs a room (R18): the player who opened it, or somebody who stands in while that player is away.

import type { CaseChangedEvent } from '@/types/case';
import type { Player, Room } from '@/types/game';

import { isOnline, publish } from '../realtime/room-bus.ts';

/** How long the others wait for somebody: enough to load the page again or to change the Wi-Fi. Tests shorten it. */
export const GRACE_MS = Number(process.env.MM_HOST_GRACE_MS) || 90_000;

export const publicIdOf = (room: Room, playerId: string): string => room.players.find(player => player.id === playerId)?.publicId ?? '';

export function withHost(room: Room, hostPlayerId: string): Room {
  return { ...room, hostPlayerId, players: room.players.map(player => ({ ...player, isHost: player.id === hostPlayerId })) };
}

/** A player this process never saw leaving is gone since the server started, or since joining if that was later. */
const awaySince = (player: Player): number => player.disconnectedAt ?? Math.max(player.joinedAt, performance.timeOrigin);

/** Nobody waits for this player any longer. */
export const isGone = (room: Room, player: Player, now: number): boolean => !isOnline(room.id, player.id) && now - awaySince(player) >= GRACE_MS;

/** The room with the right host, or the same object when nothing has to change. */
export function settleHost(room: Room, now: number): Room {
  const online = (player: Player): boolean => isOnline(room.id, player.id);
  const host = room.players.find(player => player.id === room.hostPlayerId);
  const owner = room.players.find(player => player.id === room.ownerPlayerId);
  let next = host;
  if (owner && online(owner)) {
    next = owner;
  } else if (host && isGone(room, host, now)) {
    next = room.players.find(online) ?? host;
  }
  return next && next !== host ? withHost(room, next.id) : room;
}

interface Change {
  before: Room;
  room: Room;
}

export function announceHost({ before, room }: Change): void {
  if (room.hostPlayerId !== before.hostPlayerId) {
    publish(room.id, { type: 'host_change', hostPublicId: publicIdOf(room, room.hostPlayerId) });
  }
}

/** Tells everybody in a detective room that there is something new to fetch. 'talk' = nothing the log mentions. */
export function announce(change: Change, byPlayerId: string, kind: CaseChangedEvent['kind'] = 'talk'): void {
  announceHost(change);
  const { room } = change;
  publish(room.id, { type: 'case_changed', rev: room.rev ?? 0, byPublicId: publicIdOf(room, byPlayerId), kind });
}
