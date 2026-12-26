// Tells everybody who has a room open what happens in it. There is only one process, so an emitter in memory is enough.
//
// Whatever goes through here is heard by the whole room. What only one player may know, and the truth, are fetched with the
// state, which is put together for whoever asks.

import { EventEmitter } from 'node:events';

import type { CaseChangedEvent } from '@/types/case';
import type { PublicMessage } from '@/types/game';

export type RoomEvent =
  | { type: 'room_state' } // signal: refetch projected /state (roster / lobby / status changed)
  | { type: 'phase_change'; phase: string; round: number }
  | { type: 'group_message'; message: PublicMessage }
  // An NPC speaks in front of everybody, word by word. Asked or not: when a phase of talking begins they start by themselves.
  // `messageId` becomes the id of the message. What begins ends with `npc_done`, with `npc_error` (nothing came of it), or
  // with the phase.
  | { type: 'npc_start'; messageId: string; characterId: string }
  | { type: 'npc_chunk'; messageId: string; characterId: string; text: string }
  | { type: 'npc_done'; messageId: string; characterId: string; message: PublicMessage }
  | { type: 'npc_error'; messageId: string; characterId: string }
  /** They have been asked too much in a short time: whatever was said last gets no answer. */
  | { type: 'npc_busy' }
  | { type: 'vote_update'; voteCount: number }
  // Who is there and who runs the room. Only public ids here, NEVER a real (secret) playerId.
  | { type: 'presence'; publicId: string; connected: boolean }
  | { type: 'host_change'; hostPublicId: string }
  | { type: 'reveal' }
  | CaseChangedEvent;

type RoomEventHandler = (event: RoomEvent) => void;

// On globalThis, because modules are loaded again during development while the streams stay open.
const globalForBus = globalThis as unknown as { __roomEmitters?: Map<string, EventEmitter> };
const emitters: Map<string, EventEmitter> = (globalForBus.__roomEmitters ??= new Map());

function emitterFor(roomId: string): EventEmitter {
  let emitter = emitters.get(roomId);
  if (!emitter) {
    emitter = new EventEmitter();
    emitter.setMaxListeners(0); // many concurrent SSE subscribers per room
    emitters.set(roomId, emitter);
  }
  return emitter;
}

export function publish(roomId: string, event: RoomEvent): void {
  emitters.get(roomId)?.emit('event', event);
}

const endOf = (playerId: string): string => `end:${playerId}`;

/** `seat.end` is called when that player has lost the seat. The returned function stops both. */
export function subscribe(roomId: string, handler: RoomEventHandler, seat?: { playerId: string; end: () => void }): () => void {
  const emitter = emitterFor(roomId);
  emitter.on('event', handler);
  if (seat) emitter.on(endOf(seat.playerId), seat.end);

  return () => {
    emitter.off('event', handler);
    if (seat) emitter.off(endOf(seat.playerId), seat.end);
    // Drop the emitter once nobody is listening, so empty rooms don't leak.
    if (emitter.listenerCount('event') === 0) {
      emitters.delete(roomId);
    }
  };
}

/** Ends every stream that a player has open. Whoever has no seat any more must not hear another word. */
export function endStreams(roomId: string, playerId: string): void {
  emitters.get(roomId)?.emit(endOf(playerId));
}

// How many streams every player of a room has open. lib/room/presence.ts makes something of it.
const globalForPresence = globalThis as unknown as { __roomConnCounts?: Map<string, number> };
const connCounts: Map<string, number> = (globalForPresence.__roomConnCounts ??= new Map());

function presenceKey(roomId: string, playerId: string): string {
  return `${roomId}::${playerId}`;
}

export function markConnected(roomId: string, playerId: string): { firstConnection: boolean } {
  const key = presenceKey(roomId, playerId);
  const next = (connCounts.get(key) ?? 0) + 1;
  connCounts.set(key, next);
  return { firstConnection: next === 1 };
}

export function markDisconnected(roomId: string, playerId: string): { lastConnection: boolean } {
  const key = presenceKey(roomId, playerId);
  const next = Math.max(0, (connCounts.get(key) ?? 0) - 1);
  if (next === 0) {
    connCounts.delete(key);
  } else {
    connCounts.set(key, next);
  }
  return { lastConnection: next === 0 };
}

/**
 * Whether the player has the room open right now. The stored `connected` flag cannot answer this: it stays true after a
 * server restart, and it is set on join, before the page has opened its stream.
 */
export function isOnline(roomId: string, playerId: string): boolean {
  return connCounts.has(presenceKey(roomId, playerId));
}
