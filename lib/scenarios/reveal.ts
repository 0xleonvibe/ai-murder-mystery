// What everybody learns once the votes are counted: the solution, who has played whom, and how everybody has done.

import type { Ballot, Character, ObjectiveScore, RevealInfo, Room, Scenario } from '@/types/game';

import { ballotsOf, tallyVotes } from '../game-engine/votes.ts';

export function buildReveal(room: Room, scenario: Scenario, playerId: string): RevealInfo {
  const { characters, case: { truth, murderMethod, motive } } = scenario;
  const { tally, accusedCharacterId } = tallyVotes(room, scenario);
  const ballots = ballotsOf(room, scenario);
  const cast = castOf(room, scenario);
  const killerCharacterId = characters.find(({ isKiller }) => isKiller)?.id ?? '';
  const groupCorrect = accusedCharacterId === killerCharacterId;
  const youWereKiller = room.players.find(({ id }) => id === playerId)?.assignedCharacterId === killerCharacterId;
  return {
    truth, murderMethod, motive, killerCharacterId, characters: characters.map(withoutLines),
    cast, tally, ballots, accusedCharacterId, groupCorrect, youWereKiller,
    // The culprit wins by getting away with it.
    outcome: youWereKiller === groupCorrect ? 'loss' : 'win',
    scoreboard: characters.map(character => {
      const objectives = scoresOf(character, { ballots, accusedCharacterId, killerCharacterId });
      const total = objectives.filter(({ achieved }) => achieved).reduce((sum, { points }) => sum + points, 0);
      const playerName = cast.find(({ characterId }) => characterId === character.id)?.playerName ?? null;
      return { characterId: character.id, playerName, isKiller: character.isKiller, objectives, total };
    }),
  };
}

/** A character without what is only there for the NPC. */
export function withoutLines(character: Character): Omit<Character, 'lines'> {
  const own = { ...character };
  delete own.lines;
  return own;
}

/** Who has played whom. A character stays with the player whom an NPC has replaced on the way. */
function castOf({ players, characterControl }: Room, { characters }: Scenario): RevealInfo['cast'] {
  return characters.map(({ id }) => {
    const control = characterControl[id];
    const playerId = control?.kind === 'human' ? control.playerId : control?.takenOverFromPlayerId;
    return { characterId: id, playerName: players.find(player => player.id === playerId)?.name ?? null };
  });
}

type Result = Pick<RevealInfo, 'accusedCharacterId' | 'killerCharacterId'> & { ballots: Ballot[] };

function scoresOf({ id, isKiller }: Character, { ballots, accusedCharacterId, killerCharacterId }: Result): ObjectiveScore[] {
  if (isKiller) return [{ kind: 'escape', label: '逃脱指认（凶手未被票出）', achieved: accusedCharacterId !== id, points: 2 }];
  return [
    { kind: 'not_accused', label: '未被集体指认', achieved: accusedCharacterId !== id, points: 1 },
    { kind: 'secret_hidden', label: '无人怀疑（零票）', achieved: !ballots.some(ballot => ballot.accusedCharacterId === id), points: 1 },
    { kind: 'vote_correct', label: '指认真凶', achieved: ballots.some(ballot => ballot.voterCharacterId === id && ballot.accusedCharacterId === killerCharacterId), points: 1 },
  ];
}
