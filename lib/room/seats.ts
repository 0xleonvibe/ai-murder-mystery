// Who sits down in a room and who has to leave it, in both modes.

import { randomUUID } from 'node:crypto';

import type { Player, Room } from '@/types/game';

import { pushLog } from '../case-engine/index.ts';
import { MAX_DETECTIVES } from '../limits.ts';
import { numeral } from '../numerals.ts';
import { PEN_NAMES } from '../pen-names.ts';
import { endStreams, isOnline, publish } from '../realtime/room-bus.ts';
import { changeRoom, newPlayer } from '../store/rooms.ts';
import { roomMode, scenarioOf } from './access.ts';
import { Refusal, roomNotFound } from './errors.ts';
import { announce, isGone, withHost } from './host.ts';

/** Seats outlive their players, who may come back days later. For one more than this, whoever has been away longest makes room. */
const MAX_SEATS = 8;

/** Seats never expire, so everything that counts heads counts the players who are there right now. */
export const headcount = (room: Room): number => room.players.filter(player => isOnline(room.id, player.id)).length;

/** Somebody runs the room, or has only stepped out, to send the room code for instance. */
export function isLed(room: Room): boolean {
  const host = room.players.find(({ id }) => id === room.hostPlayerId);
  return headcount(room) > 0 || (host !== undefined && !isGone(room, host, Date.now()));
}

/** Whom the host has sent away. The seat is remembered, so that the browser it belongs to cannot simply take another one. */
export const wasRemoved = (room: Room, playerId: string): boolean => room.removedPlayerIds?.includes(playerId) ?? false;

/** Why nobody new can sit down, or undefined when somebody can. */
function refusalOf(room: Room): Refusal | undefined {
  // At any stage: the room code doubles as the save code for players who have lost their cookie.
  if (roomMode(room) === 'detective') return headcount(room) < MAX_DETECTIVES ? undefined : new Refusal('not_available', `房间已满，最多${MAX_DETECTIVES}个人一起查。`);
  // There are as many seats as characters, which are dealt out at the start.
  if (room.status !== 'lobby') return new Refusal('wrong_stage', '这一局已经开始了，不能再加座位。');
  return room.players.length < scenarioOf(room).characters.length ? undefined : new Refusal('not_available', '没有空座位了。等有人离开再来。');
}

export const hasSeat = (room: Room): boolean => !refusalOf(room);

/** Gives somebody new a seat. `claimed` is the one that the browser had in this room before. */
export function sitDown(roomId: string, name: string, claimed: string | null = null): { room: Room; player: Player } {
  const change = changeRoom<Player>(roomId, room => {
    if (claimed && wasRemoved(room, claimed)) throw new Refusal('removed', '房主请你离开了这一局。');
    const { player, left } = signOn(room, name);
    const refusal = left ? undefined : refusalOf(room);
    if (refusal) throw refusal;
    const next = left ? { ...room, players: room.players.map(other => (other === left ? player : other)) } : addPlayer(room, player);
    // Whoever comes into a case that nobody leads any more does so.
    return { next: roomMode(room) === 'classic' || isLed(room) ? next : withHost(next, player.id), result: player };
  });
  if (!change?.result) throw roomNotFound();
  tell(change, change.result.id, 'join');
  return { room: change.room, player: change.result };
}

/**
 * Somebody new, with a name that nobody else in the room has: with a number, if need be. `left` is the seat to take over,
 * one that they have left behind themselves when they first came with another browser. Not when the game has made the name
 * up, which can be the same for two people.
 */
function signOn(room: Room, wanted: string): { player: Player; left?: Player } {
  const isOwn = wanted !== '' && !PEN_NAMES.includes(wanted);
  const unnamed = roomMode(room) === 'classic' ? '玩家' : '侦探';
  for (let n = 1; ; n += 1) {
    const name = !wanted ? unnamed + n : n > 1 ? wanted + numeral(n) : wanted;
    const same = room.players.find(player => player.name === name);
    if (!same) return { player: newPlayer(name, false) };
    if (isOwn && isLeftBehind(room, same)) return { player: { ...newPlayer(name, false), publicId: same.publicId }, left: same };
  }
}

/** Nobody has done anything in the lobby yet, so nothing gets lost. */
const isLeftBehind = ({ id, status, hostPlayerId, ownerPlayerId }: Room, player: Player): boolean =>
  status === 'lobby' && ![hostPlayerId, ownerPlayerId].includes(player.id) && !isOnline(id, player.id);

function addPlayer(room: Room, player: Player): Room {
  if (!room.caseState) return { ...room, players: [...room.players, player] };
  const caseState = { ...room.caseState, log: [...room.caseState.log] };
  pushLog(caseState, { id: randomUUID(), kind: 'join', text: `${player.name}加入了调查`, byPublicId: player.publicId, at: player.joinedAt });
  return { ...room, caseState, players: [...makeRoom(room), player] };
}

/** Whom the players of a case see. The seat of somebody who has gone without ever doing anything is kept, but not shown. */
export function rosterOf(room: Room, viewerId: string): Player[] {
  const now = Date.now();
  return room.players.filter(player => (
    room.status === 'lobby' || player.hasActed || [room.hostPlayerId, viewerId].includes(player.id) || !isGone(room, player, now)
  ));
}

/** The players of a room that still has a seat to give. */
function makeRoom({ id, players, hostPlayerId, ownerPlayerId }: Room): Player[] {
  if (players.length < MAX_SEATS) return players;
  const away = players.filter(player => ![hostPlayerId, ownerPlayerId].includes(player.id) && !isOnline(id, player.id));
  const lastSeen = ({ lastSeenAt, joinedAt }: Player): number => lastSeenAt ?? joinedAt;
  const longest = away.reduce((a, b) => (lastSeen(b) < lastSeen(a) ? b : a));
  return players.filter(player => player !== longest);
}

/** The host takes somebody's seat away. Players only know each other by `publicId`. */
export function removePlayer(roomId: string, hostId: string, publicId: string): void {
  const change = changeRoom<Player>(roomId, room => {
    if (room.hostPlayerId !== hostId) throw new Refusal('host_only', '只有房主可以请人离开。');
    // From then on, everybody at a classic table plays a part.
    if (roomMode(room) === 'classic' && room.status !== 'lobby') throw new Refusal('wrong_stage', '这一局已经开始了，不能再请人离开。');
    const target = room.players.find(player => player.publicId === publicId);
    if (!target) throw new Refusal('not_available', '房间里没有这个人。');
    if (target.id === hostId) throw new Refusal('bad_request', '不能把自己请出去。');
    // Somebody who is away has only made room for others, and is welcome to come back.
    const removedPlayerIds = [...(room.removedPlayerIds ?? []), ...(isOnline(roomId, target.id) ? [target.id] : [])];
    const ownerPlayerId = target.id === room.ownerPlayerId ? hostId : room.ownerPlayerId;
    return { next: { ...room, ownerPlayerId, removedPlayerIds, players: room.players.filter(player => player !== target) }, result: target };
  });
  if (!change?.result) throw roomNotFound();
  tell(change, hostId);
  endStreams(roomId, change.result.id);
}

/** Everybody looks at the room again. */
export function tell(change: { before: Room; room: Room }, byPlayerId: string, kind?: 'join'): void {
  if (roomMode(change.room) === 'detective') announce(change, byPlayerId, kind);
  else publish(change.room.id, { type: 'room_state' });
}
