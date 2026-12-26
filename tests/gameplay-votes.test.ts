// What the NPCs make of what is said and shown at the table, and whom they vote for in the end. They go by what everybody
// knows: who did it, and what a clue means, must not change a single vote.

import type { CharacterMemory, Room, Scenario } from '@/types/game';

import { castMissingVotes } from '../lib/agents/npc-voter.ts';
import { hearAccusation, initializeMemory, updateSuspicion } from '../lib/game-engine/memory-manager.ts';
import { presentClue } from '../lib/game-engine/room-investigation.ts';
import { voteAgain } from '../lib/game-engine/room-engine.ts';
import { speakUp } from '../lib/game-engine/table-talk.ts';
import { scenario as mini, Table } from './support/classic.ts';
import { check, finish } from './support/check.ts';

/** Five suspects. A player plays 甲一, and 乙二 did it. */
const scenario: Scenario = {
  ...mini,
  characters: [...mini.characters, ...['丁四', '戊五'].map((name, i) => ({ ...mini.characters[2], id: `ch_${'de'[i]}`, name, isKiller: false }))],
};
const [player, ...others] = scenario.characters;

function table(id = 'r1'): Room {
  const { room } = new Table('DISCUSSION_1', id);
  return {
    ...room, players: room.players.slice(0, 1),
    characterControl: { [player.id]: { kind: 'human', playerId: 'p0' }, ...Object.fromEntries(others.map(({ id }) => [id, { kind: 'npc' }])) },
    characterMemories: Object.fromEntries(others.map(character => [character.id, initializeMemory(character)])),
  };
}
let ids = 0;
const say = (room: Room, content: string, played = scenario): Room =>
  speakUp(room, played, { id: `line-${ids += 1}`, role: 'player', characterId: player.id, playerId: 'p0', content, timestamp: 0 });
/** The player lays a clue on the table. */
function show(room: Room, content: string, played = scenario, significance = ''): Room {
  const clue = { id: `clue-${ids += 1}`, content, type: 'private' as const, significance, availableInRound: 1 };
  return presentClue({ ...room, discoveredClues: { p0: [clue] } }, played, 'p0', clue.id);
}
/** `ch_b→ch_c 我最怀疑丙三：…` for every NPC. */
function votesOf(room: Room, played = scenario): string[] {
  const { votes, voteReasons = {} } = castMissingVotes({ ...room, currentPhase: 'VOTING' }, played);
  return Object.entries(votes).map(([voter, accused]) => `${voter.slice(4)}→${accused} ${voteReasons[voter.slice(4)]}`);
}
const accusedBy = (votes: string[]): string[] => votes.map(vote => vote.slice(5, 9));

console.log('A player names somebody twice, and shows a clue:');
const course = (played = scenario, significance = ''): Room =>
  show(say(say(table(), '我觉得丙三很可疑。', played), '丙三，你在撒谎！', played), '旧照片：丙三和失主的合影。', played, significance);
const votes = votesOf(course());
check('the others follow', accusedBy(votes).filter(accused => accused === 'ch_c').length === 3, votes.join(' | '));
check('they say why', votes.filter(vote => vote.includes('→ch_c')).every(vote => vote.endsWith(' 我最怀疑丙三：甲一当众指认过，和「旧照片」有牵扯。')), votes.join(' | '));
check('and the accused turns against the accuser', votes.some(vote => vote === 'ch_c→ch_a 我最怀疑甲一：甲一把矛头指向了我。'), votes.join(' | '));
check('to ask a question, or to defend somebody, is no accusation', votesOf(say(say(table(), '丙三，你是凶手吗？'), '丙三不是凶手。')).join() === votesOf(table()).join());

console.log('Nothing has happened:');
const guesses = Array.from({ length: 24 }, (_, i) => votesOf(table(`room-${i}`)));
check('the votes are scattered', scenario.characters.every(({ id }) => guesses.some(votes => accusedBy(votes).includes(id))) && new Set(guesses.map(votes => accusedBy(votes).join())).size > 12, guesses.map(votes => accusedBy(votes).join()).join(' | '));
check('nobody votes for themselves', guesses.flat().every(vote => vote.slice(0, 4) !== vote.slice(5, 9)));
check('everybody admits that it is a guess, and not in the same words', guesses.flat().every(vote => vote.includes('写')) && new Set(guesses[0].map(vote => vote.replace(/^.* |[甲乙丙丁戊][一二三四五]/g, ''))).size > 1, guesses[0].join(' | '));
check('asked again, they stand by it', votesOf(table()).join() === votesOf(table()).join());
check('after a tie they do not all vote the same way again', Array.from({ length: 24 }, (_, i) => table(`room-${i}`)).some(room => accusedBy(votesOf(voteAgain(room))).join() !== accusedBy(votesOf(room)).join()));

console.log('Who did it is nowhere in a vote:');
/** The same game with another solution. Everything that only the author knows has changed. */
const otherwise = (culprit: string): Scenario => ({
  ...scenario, case: { ...scenario.case, truth: '另一个真相', murderMethod: '另一种手法', motive: '另一个动机' },
  characters: scenario.characters.map(character => ({
    ...character, isKiller: character.id === culprit, privateScript: `另一本剧本${character.id}`, secrets: ['另一个秘密'], alibi: { ...character.alibi, truth: '另一种实情' }, lines: [], testimony: undefined,
  })),
});
for (const { id, name } of scenario.characters) {
  const played = otherwise(id);
  check(`with ${id} as the culprit, every vote and every reason is the same`, votesOf(course(played, `说明${name}是凶手`), played).join() === votes.join() && votesOf(table(), played).join() === votesOf(table()).join());
}

console.log('What an NPC keeps in mind:');
const levelOf = (memory: CharacterMemory, id: string): number => memory.suspicions.find(({ characterId }) => characterId === id)?.level ?? 3;
const calm = initializeMemory(others[0]);
const cornered = hearAccusation(calm, { accused: [others[0].id], by: player });
check('whoever is accused gets nervous', cornered.emotionalState === '慌乱' && levelOf(cornered, player.id) === 5);
const [guarded, calmer] = [1, 2].map(times => Array.from({ length: times }).reduce<CharacterMemory>(memory => hearAccusation(memory, { accused: [], by: player }), cornered));
check('and calms down step by step', guarded.emotionalState === '戒备' && calmer.emotionalState === '警惕' && levelOf(calmer, player.id) === 5);
check('nobody is suspected beyond ten, or below nothing', levelOf(updateSuspicion(calm, 'ch_c', 99, '?'), 'ch_c') === 10 && levelOf(updateSuspicion(calm, 'ch_c', -99, '?'), 'ch_c') === 0);
check('the same reason is given once', updateSuspicion(updateSuspicion(calm, 'ch_c', 1, '慌张'), 'ch_c', 1, '慌张').suspicions[0].reasons.join() === '慌张');

finish();
