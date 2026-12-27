// What everybody learns once the votes are counted: the solution, who has played whom, and how everybody has done.

import type { ClassicGoal } from '@/types/case';
import type { Ballot, Character, CharacterScript, RevealInfo, Room, Scenario, Testimony } from '@/types/game';

import { ballotsOf, tallyVotes } from '../game-engine/votes.ts';
import { testimonyOf } from './testimony.ts';

export function buildReveal(room: Room, scenario: Scenario, playerId: string): RevealInfo {
  const { characters, case: { truth, murderMethod, motive } } = scenario;
  const { tally, accusedCharacterId } = tallyVotes(room, scenario);
  const ballots = ballotsOf(room, scenario);
  const cast = castOf(room, scenario);
  const killerCharacterId = characters.find(({ isKiller }) => isKiller)?.id ?? '';
  const groupCorrect = accusedCharacterId === killerCharacterId;
  const youWereKiller = room.players.find(({ id }) => id === playerId)?.assignedCharacterId === killerCharacterId;
  const result: Result = { ballots, accusedCharacterId, killerCharacterId, shown: new Set(room.publicClues.map(({ id }) => id)) };
  return {
    truth, murderMethod, motive, killerCharacterId, characters: characters.map(character => toScript(character, testimonyOf(character, scenario))),
    cast, tally, ballots, accusedCharacterId, groupCorrect, youWereKiller,
    // The culprit wins by getting away with it.
    outcome: youWereKiller === groupCorrect ? 'loss' : 'win',
    scoreboard: characters.map(character => {
      const objectives = goalsOf(character).map(goal => ({ text: goal.text, points: goal.points, achieved: isReached(goal, character.id, result) }));
      const total = objectives.filter(({ achieved }) => achieved).reduce((sum, { points }) => sum + points, 0);
      const playerName = cast.find(({ characterId }) => characterId === character.id)?.playerName ?? null;
      return { characterId: character.id, playerName, isKiller: character.isKiller, objectives, total };
    }),
  };
}

/** A character as its player reads it. `testimony` is what of it may be read by now. */
export function toScript(character: Character, testimony: Testimony): CharacterScript {
  const { id, name, age, occupation, personality, speakingStyle, portrait, publicInfo, privateScript, isKiller, relationships, objectives, alibi, secrets, goals = [] } = character;
  return {
    id, name, age, occupation, personality, speakingStyle, portrait, publicInfo, privateScript, isKiller, relationships, objectives, alibi, secrets, testimony,
    goals: goals.map(({ text, points }) => ({ text, points })),
  };
}

/** Who has played whom. A character stays with the player whom an NPC has replaced on the way. */
function castOf({ players, characterControl }: Room, { characters }: Scenario): RevealInfo['cast'] {
  return characters.map(({ id }) => {
    const control = characterControl[id];
    const playerId = control?.kind === 'human' ? control.playerId : control?.takenOverFromPlayerId;
    return { characterId: id, playerName: players.find(player => player.id === playerId)?.name ?? null };
  });
}

// ───────────────────────── how everybody has done ─────────────────────────

/** For scripts that say nothing about it. */
const CULPRITS_GOAL: ClassicGoal = { kind: 'not_accused', text: '没被大家认出来', points: 2 };
const GOALS: ClassicGoal[] = [
  { kind: 'not_accused', text: '没被错当成凶手', points: 1 },
  { kind: 'votes_at_most', votes: 0, text: '一票也没沾上', points: 1 },
  { kind: 'vote_right', text: '投对了凶手', points: 1 },
];
const goalsOf = ({ goals, isKiller }: Character): ClassicGoal[] => goals ?? (isKiller ? [CULPRITS_GOAL] : GOALS);

interface Result extends Pick<RevealInfo, 'accusedCharacterId' | 'killerCharacterId'> {
  ballots: Ballot[];
  /** The clues that were on the table when the votes were counted. */
  shown: ReadonlySet<string>;
}

function isReached(goal: ClassicGoal, selfId: string, { ballots, accusedCharacterId, killerCharacterId, shown }: Result): boolean {
  switch (goal.kind) {
    case 'vote_right': return ballots.some(ballot => ballot.voterCharacterId === selfId && ballot.accusedCharacterId === killerCharacterId);
    case 'not_accused': return accusedCharacterId !== selfId;
    case 'votes_at_most': return ballots.filter(ballot => ballot.accusedCharacterId === selfId).length <= goal.votes;
    case 'other_not_accused': return accusedCharacterId !== goal.characterId;
    case 'card_shown': return shown.has(goal.cardId);
    case 'card_hidden': return !shown.has(goal.cardId);
  }
}
