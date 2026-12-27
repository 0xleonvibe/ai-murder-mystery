// What becomes of a classic room: how it starts, how it moves on, and who plays for somebody who has left. Pure, so that
// routes can run it inside changeRoom.

import type { Player, Room, Scenario } from '@/types/game';

import { Refusal } from '../room/errors.ts';
import { FLOWS, minutesOf } from './flow.ts';
import { initializeMemory } from './memory-manager.ts';
import { requirePlaying } from './phase-gate.ts';
import { getNextPhase, narrationForPhase, roundForPhase } from './phase-manager.ts';
import { systemMessage } from './system-message.ts';
import { sayAloud } from './table-talk.ts';
import { connectedHumanVoteState, tallyVotes } from './votes.ts';

function shuffle<T>(input: T[]): T[] {
  const items = [...input];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Every player draws a character, the culprit being one of them. NPCs play the rest. */
export function startGame(room: Room, scenario: Scenario, now: number): Room {
  const drawn = shuffle(scenario.characters.map(({ id }) => id));
  const players = room.players.map((player, i) => ({ ...player, assignedCharacterId: drawn[i] }));
  const characterControl: Room['characterControl'] = {};
  const characterMemories: Room['characterMemories'] = {};
  for (const character of scenario.characters) {
    const player = players.find(({ assignedCharacterId }) => assignedCharacterId === character.id);
    characterControl[character.id] = player ? { kind: 'human', playerId: player.id } : { kind: 'npc' };
    if (!player) characterMemories[character.id] = initializeMemory(character);
  }
  const started: Room = { ...room, players, characterControl, characterMemories, status: 'in_progress', currentPhase: 'READING', round: 1 };
  return withClock(started, scenario, now);
}

// ───────────────────────── phases ─────────────────────────

/** When the phase a room is in ends by itself. Never, unless the host has chosen that and the phase has a length. */
export function phaseDeadlineFor({ autoAdvance, currentPhase, phaseSequence = FLOWS.standard }: Room, scenario: Scenario, now: number): number | undefined {
  const minutes = minutesOf(scenario, phaseSequence)[currentPhase] ?? 0;
  return autoAdvance && currentPhase !== 'REVEAL' && minutes > 0 ? now + minutes * 60_000 : undefined;
}

const withClock = (room: Room, scenario: Scenario, now: number): Room => ({ ...room, phaseDeadline: phaseDeadlineFor(room, scenario, now) });

/** The next phase, whatever may speak against it. */
export function advanceRoom(room: Room): Room {
  const next = getNextPhase(room.currentPhase, room.phaseSequence);
  if (!next) return room;
  return { ...room, currentPhase: next, round: roundForPhase(next, room.round), status: next === 'REVEAL' ? 'finished' : room.status };
}

interface Step {
  /** The phase that is to end. Without it, two requests at the same time would skip one. */
  expectedPhase?: string;
  /** Does not wait for the votes that are missing. */
  force?: boolean;
  /** The time is up. Any player may say so, and then nothing is waited for. */
  auto?: boolean;
}

/**
 * Moves a game on, with the words that go with it. After a tie everybody votes once more instead, between those with the
 * most votes; when that does not decide it either, nobody is accused and the culprit gets away.
 */
export function moveOn(room: Room, scenario: Scenario, playerId: string, { expectedPhase, force, auto }: Step, now: number): Room {
  if (auto) {
    if (!room.autoAdvance || room.phaseDeadline === undefined || now < room.phaseDeadline) throw new Refusal('deadline_not_reached', '时间还没到。');
  } else if (room.hostPlayerId !== playerId) {
    throw new Refusal('host_only', '只有房主可以往下推进。');
  }
  if (expectedPhase !== undefined && expectedPhase !== room.currentPhase) throw new Refusal('stale_phase', '已经进入下一个阶段了。');
  requirePlaying(room);

  if (room.currentPhase === 'VOTING') {
    if (!auto && !Object.keys(room.votes).length) throw new Refusal('not_available', '还没有人投票，至少要有一票才能揭晓。');
    if (!auto && !force && !connectedHumanVoteState(room).allHumansVoted) {
      throw new Refusal('awaiting_votes', '还有人没投票。可以再等等，也可以不等他们，直接揭晓。');
    }
    if (!room.voteRevoteCount && tallyVotes(room, scenario).tied.length) return withClock(voteAgain(room, scenario), scenario, now);
  }

  const next = advanceRoom(room);
  return withClock(sayAloud(next, systemMessage(narrationForPhase(next.currentPhase, scenario))), scenario, now);
}

/** After a tie, for the one time that this is done. */
export function voteAgain(room: Room, scenario: Scenario): Room {
  const { tied, tally } = tallyVotes(room, scenario);
  const names = scenario.characters.filter(({ id }) => tied.includes(id)).map(({ name }) => name).join('、');
  return sayAloud(
    { ...room, votes: {}, voteReasons: {}, voteRevoteCount: 1, runoff: tied },
    systemMessage(`${names}，每人 ${tally[0].votes} 票，分不出来。大家再投一次，只在这 ${tied.length} 个人里选。要是还分不出来，谁也不指认，凶手就脱身了。`),
  );
}

// ───────────────────────── players who are away ─────────────────────────

/** An NPC takes over a character. It knows what is on the table, but nothing out of the notebook of the player. */
export function takeOverSeatAsNpc(room: Room, scenario: Scenario, characterId: string): Room {
  const character = scenario.characters.find(({ id }) => id === characterId);
  const control = room.characterControl[characterId];
  if (!character || control?.kind !== 'human') return room;
  return {
    ...room,
    characterControl: { ...room.characterControl, [characterId]: { kind: 'npc', takenOverFromPlayerId: control.playerId } },
    characterMemories: { ...room.characterMemories, [characterId]: initializeMemory(character) },
  };
}

/** Hands the characters of these players to NPCs. Returns the same object when there is nothing to hand over. */
export function replacePlayers(room: Room, scenario: Scenario, gone: (player: Player) => boolean): Room {
  return room.players.filter(gone).reduce((next, { id }) => {
    const seat = Object.entries(next.characterControl).find(([, control]) => control.kind === 'human' && control.playerId === id);
    return seat ? takeOverSeatAsNpc(next, scenario, seat[0]) : next;
  }, room);
}

/** Gives a returning player the character back that an NPC has been playing meanwhile. */
export function reclaimSeat(room: Room, playerId: string): Room {
  const seat = Object.entries(room.characterControl).find(([, control]) => control.kind === 'npc' && control.takenOverFromPlayerId === playerId);
  return seat ? { ...room, characterControl: { ...room.characterControl, [seat[0]]: { kind: 'human', playerId } } } : room;
}

export function npcCharacterIds(room: Room): string[] {
  return Object.entries(room.characterControl).filter(([, control]) => control.kind === 'npc').map(([characterId]) => characterId);
}
