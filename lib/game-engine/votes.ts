// The votes of a classic game, from the first to the count. Pure, so that routes can run it inside changeRoom.

import type { Ballot, Character, Player, Room, Scenario } from '@/types/game';

import { Refusal } from '../room/errors.ts';
import { requirePhase } from './phase-gate.ts';

/** Votes are filed under the player, or under this for a character that an NPC plays. */
export const npcVoteKey = (characterId: string): string => `npc:${characterId}`;

export interface NpcVote {
  accusedCharacterId: string;
  /** Nobody hears it before the count: whoever knew whom the NPCs suspect could follow them, or save the culprit. */
  reason: string;
}

/** Everybody else. After a tie, those among them who had the most votes. */
export const candidatesFor = ({ runoff }: Room, { characters }: Scenario, voterId?: string): Character[] =>
  characters.filter(({ id }) => id !== voterId && (!runoff || runoff.includes(id)));

/** The vote of a player. It replaces the one an NPC may have cast for the character while the player was away. */
export function castVote(room: Room, scenario: Scenario, player: Player, accusedCharacterId: string): Room {
  requirePhase(room, 'allowsVoting');
  // Whoever is among the last few may name themselves, as in the first vote.
  if (!candidatesFor(room, scenario).some(({ id }) => id === accusedCharacterId)) {
    throw new Refusal('not_available', room.runoff ? '这一次只能在票数最多的几个人里选。' : '没有这个人。');
  }
  const characterId = player.assignedCharacterId ?? '';
  const votes = { ...room.votes, [player.id]: accusedCharacterId };
  const voteReasons = { ...room.voteReasons };
  delete votes[npcVoteKey(characterId)];
  delete voteReasons[characterId];
  return { ...room, votes, voteReasons };
}

export function castNpcVote(room: Room, characterId: string, { accusedCharacterId, reason }: NpcVote): Room {
  return {
    ...room,
    votes: { ...room.votes, [npcVoteKey(characterId)]: accusedCharacterId },
    voteReasons: { ...room.voteReasons, [characterId]: reason },
  };
}

/** An NPC plays the character and there is no vote yet, not even from the player it has replaced. */
export function owesVote({ characterControl, votes }: Room, characterId: string): boolean {
  const control = characterControl[characterId];
  return control?.kind === 'npc' && !votes[npcVoteKey(characterId)] && !(control.takenOverFromPlayerId && votes[control.takenOverFromPlayerId]);
}

interface Turnout {
  connectedHumanCount: number;
  humansVotedCount: number;
  /** Also when there is nobody left to wait for. */
  allHumansVoted: boolean;
}

/** How many of the players who are there have voted. Not for whom. */
export function connectedHumanVoteState({ players, votes }: Room): Turnout {
  const present = players.filter(player => player.assignedCharacterId && player.connected);
  const voted = present.filter(({ id }) => votes[id] !== undefined);
  return { connectedHumanCount: present.length, humansVotedCount: voted.length, allHumansVoted: voted.length === present.length };
}

// ───────────────────────── the count ─────────────────────────

interface Count {
  /** Everybody, most votes first. */
  tally: { characterId: string; votes: number }[];
  /** Whom most of the table accuses, or nobody. */
  accusedCharacterId: string | null;
  /** Those with the same number of votes at the top, if there is more than one. */
  tied: string[];
}

export function tallyVotes({ votes }: Room, { characters }: Scenario): Count {
  const accused = Object.values(votes);
  const tally = characters
    .map(({ id }) => ({ characterId: id, votes: accused.filter(other => other === id).length }))
    .sort((a, b) => b.votes - a.votes);
  const top = tally.filter(({ votes: count }) => count > 0 && count === tally[0].votes).map(({ characterId }) => characterId);
  return { tally, accusedCharacterId: top.length === 1 ? top[0] : null, tied: top.length > 1 ? top : [] };
}

/** Who has voted for whom. A vote is filed under the id of the player, which opens the seat, so none may get out by it. */
export function ballotsOf({ votes, voteReasons = {}, players }: Room, { characters }: Scenario): Ballot[] {
  return characters.flatMap(({ id }) => {
    const player = players.find(({ assignedCharacterId }) => assignedCharacterId === id);
    const byPlayer = player && votes[player.id];
    const accusedCharacterId = byPlayer ?? votes[npcVoteKey(id)];
    if (!accusedCharacterId) return [];
    return [{ voterCharacterId: id, accusedCharacterId, ...(byPlayer ? {} : { reason: voteReasons[id] }) }];
  });
}
