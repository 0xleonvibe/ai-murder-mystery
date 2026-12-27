// Whom the NPCs suspect at the table of a classic game, and whom they vote for in the end. They go by what everybody there
// can check: who did it, and what a clue means, must not change a single vote.

import type { Room, Scenario } from '@/types/game';

import { castMissingVotes } from '../lib/agents/npc-voter.ts';
import { initializeMemory } from '../lib/game-engine/memory-manager.ts';
import { voteAgain } from '../lib/game-engine/room-engine.ts';
import { presentClue } from '../lib/game-engine/room-investigation.ts';
import { mattersOf, moodOf } from '../lib/game-engine/suspicion.ts';
import { speakUp } from '../lib/game-engine/table-talk.ts';
import { castVote } from '../lib/game-engine/votes.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { scenario as mini, Table } from './support/classic.ts';
import { check, finish, refusalOf } from './support/check.ts';

/** Five suspects. A player plays 甲一, 乙二 did it, 丙三 spares 甲一, and the last two have no claims that could fall. */
const scenario: Scenario = {
  ...mini,
  characters: [...mini.characters, ...['丁四', '戊五'].map((name, i) => ({ ...mini.characters[2], id: `ch_${'de'[i]}`, name, lines: [], spares: [] }))],
};
const [player, ...others] = scenario.characters;
const clues = scenario.locations.flatMap(place => place.clues);

function table(id = 'r1'): Room {
  const { room } = new Table('FINAL_DISCUSSION', id);
  return {
    ...room, players: room.players.slice(0, 1),
    characterControl: { [player.id]: { kind: 'human', playerId: 'p0' }, ...Object.fromEntries(others.map(({ id }) => [id, { kind: 'npc' }])) },
    characterMemories: Object.fromEntries(others.map(character => [character.id, initializeMemory(character)])),
  };
}
/** The same in many rooms: opinions differ from one to the next. */
const tables = (course: (room: Room) => Room = room => room): Room[] => Array.from({ length: 24 }, (_, i) => course(table(`room-${i}`)));

let ids = 0;
const say = (room: Room, content: string): Room =>
  speakUp(room, { id: `line-${ids += 1}`, role: 'player', characterId: player.id, playerId: 'p0', content, timestamp: 0 });
/** The player shows a clue. */
const show = (room: Room, clueId: string, played = scenario): Room =>
  presentClue({ ...room, discoveredClues: { p0: played.locations.flatMap(place => place.clues) } }, 'p0', clueId);
/** Somebody has found a clue that everybody can see. */
const find = (room: Room, clueId: string): Room => ({ ...room, publicClues: [...room.publicClues, clues.find(({ id }) => id === clueId)!] });

interface Vote {
  voter: string;
  accused: string;
  reason: string;
}
function votesOf(room: Room, played = scenario): Vote[] {
  const { votes, voteReasons = {} } = castMissingVotes({ ...room, currentPhase: 'VOTING' }, played);
  return Object.entries(votes).map(([voter, accused]) => ({ voter: voter.slice(4), accused, reason: voteReasons[voter.slice(4)] }));
}
const told = (votes: Vote[]): string => votes.map(({ voter, accused, reason }) => `${voter}→${accused} ${reason}`).join(' | ');
/** Who gets votes in any of the rooms. */
const accusedIn = (rooms: Room[]): string => [...new Set(rooms.flatMap(room => votesOf(room).map(({ accused }) => accused)))].sort().join();

console.log('Nothing speaks against anybody:');
{
  const guesses = tables().map(room => votesOf(room));
  check('the votes are scattered', accusedIn(tables()) === 'ch_a,ch_b,ch_c,ch_d,ch_e' && new Set(guesses.map(votes => votes.map(({ accused }) => accused).join())).size > 12, guesses.map(told).join('\n'));
  check('nobody votes for themselves', guesses.flat().every(({ voter, accused }) => voter !== accused));
  check('and not for whom they spare', guesses.flat().every(({ voter, accused }) => voter !== 'ch_c' || accused !== 'ch_a'));
  const named = (accused: string): string => scenario.characters.find(({ id }) => id === accused)!.name;
  check('everybody says in their own words that it is a guess', guesses.flat().every(({ voter, accused, reason }) =>
    scenario.characters.find(({ id }) => id === voter)!.phrases!.vote.some(phrase => phrase.replace('{name}', named(accused)) === reason)), told(guesses[0]));
  check('asked again, they stand by it', told(votesOf(table())) === told(votesOf(table())));
}

console.log('A name on a clue:');
{
  const lists = ['登记簿：丙三，六点半到。', '值班表：丙三当值。', '证词：有人看见丙三在走廊。'].map((content, i) => ({ id: `list-${i}`, content, type: 'public' as const, significance: '', availableInRound: 1 }));
  const named = tables(room => ({ ...room, publicClues: lists }));
  check('counts for nothing', named.map(room => told(votesOf(room))).join() === tables().map(room => told(votesOf(room))).join(), told(votesOf(named[0])));
}

console.log('A clue that breaks a claim:');
{
  const found = tables(room => find(room, 'ev_05'));
  check('speaks against whose claim it was, and against nobody else', mattersOf(found[0], scenario).map(({ characterId, clueName }) => `${characterId} ${clueName}`).join() === 'ch_b 木箱');
  const votes = found.flatMap(room => votesOf(room));
  check('everybody votes for that one', votes.every(({ voter, accused }) => (accused === 'ch_b') === (voter !== 'ch_b')), told(votes));
  check('and names the clue as the reason', votes.filter(({ accused }) => accused === 'ch_b').every(({ reason }) => reason.includes('乙二') && reason.includes('「木箱」')), told(votes.slice(0, 4)));
  const both = tables(room => find(find(room, 'ev_05'), 'ev_08'));
  check('with something against two, opinions differ', accusedIn(both) === 'ch_b,ch_c' && both.some(room => new Set(votesOf(room).filter(({ voter }) => 'ch_d,ch_e'.includes(voter)).map(({ accused }) => accused)).size === 2), both.map(room => told(votesOf(room))).join('\n'));
  // The part of the script that says what breaks it is left out in many of those that hosts bring along.
  const plain: Scenario = { ...scenario, characters: scenario.characters.map(character => ({ ...character, lines: undefined })) };
  const pointing = { ...table(), publicClues: [{ id: 'x', content: '手套：绣着丙三的名字。', type: 'public' as const, significance: '', availableInRound: 1 }] };
  check('without that, it counts who is named on it', votesOf(pointing, plain).every(({ voter, accused }) => (accused === 'ch_c') === (voter !== 'ch_c')), told(votesOf(pointing, plain)));
}

console.log('A player accuses somebody:');
{
  /** Of the two whom nothing of it concerns, in all the rooms. */
  const votesFor = (id: string, rooms: Room[]): number => rooms.flatMap(room => votesOf(room)).filter(({ voter, accused }) => ['ch_d', 'ch_e'].includes(voter) && accused === id).length;
  const accuse = (room: Room): Room => say(find(room, 'ev_05'), '丙三，你在撒谎！');
  const [quiet, loud, proven] = [votesFor('ch_c', tables(room => find(room, 'ev_05'))), votesFor('ch_c', tables(accuse)), votesFor('ch_c', tables(room => accuse(show(room, 'ev_08'))))];
  check('some of the others follow, and all of them with a proof', quiet === 0 && loud > 10 && loud < 40 && proven === 48, `${quiet} ${loud} ${proven} of 48`);
  check('the accused turns against the accuser', tables(room => say(room, '丁四，你在撒谎！')).every(room => votesOf(room).find(({ voter }) => voter === 'ch_d')!.accused === 'ch_a'));
  check('to ask a question, or to defend somebody, is no accusation', told(votesOf(say(say(table(), '丙三，你是凶手吗？'), '丙三不是凶手。'))) === told(votesOf(table())));
  check('whom somebody spares is safe from them', tables(room => show(find(room, 'ev_05'), 'ev_02')).every(room => votesOf(room).find(({ voter }) => voter === 'ch_c')!.accused === 'ch_b'));
}

console.log('After a tie:');
{
  const tied: Room = { ...table(), currentPhase: 'VOTING', votes: { p0: 'ch_c', 'npc:ch_b': 'ch_c', 'npc:ch_c': 'ch_d', 'npc:ch_d': 'ch_e', 'npc:ch_e': 'ch_d' } };
  const again = voteAgain(tied, scenario);
  check('the host says between whom, and with how many votes', again.runoff?.join() === 'ch_c,ch_d' && again.groupChatHistory.at(-1)!.content.startsWith('丙三、丁四，每人 2 票'), again.groupChatHistory.at(-1)!.content);
  const rooms = tables(room => voteAgain({ ...tied, id: room.id }, scenario));
  check('the others choose between those only', accusedIn(rooms) === 'ch_c,ch_d', accusedIn(rooms));
  const spared = votesOf({ ...again, runoff: ['ch_a', 'ch_c'] });
  check('even whom they spare, if it is that or themselves', spared.find(({ voter }) => voter === 'ch_c')!.accused === 'ch_a', told(spared));
  const everybody = { ...tied, votes: { p0: 'ch_b', 'npc:ch_b': 'ch_c', 'npc:ch_c': 'ch_d', 'npc:ch_d': 'ch_e', 'npc:ch_e': 'ch_a' } };
  const you = again.players[0];
  check('and so do the players', again.runoff!.every(id => castVote(again, scenario, you, id).votes[you.id] === id) && refusalOf(() => castVote(again, scenario, you, 'ch_e')) === 'not_available 这一次只能在票数最多的几个人里选。', refusalOf(() => castVote(again, scenario, you, 'ch_e')));
  check('in the first vote it is anybody who is there, and not before it is time', refusalOf(() => castVote(tied, scenario, you, 'ch_e')) === '' && refusalOf(() => castVote(tied, scenario, you, 'ghost')) === 'not_available 没有这个人。'
    && refusalOf(() => castVote(table(), scenario, you, 'ch_e')) === 'wrong_stage 还没到投票的时候，等讨论完再投。');
  check('they do not all vote the same way again', tables().some(({ id }) => told(votesOf(voteAgain({ ...everybody, id }, scenario))) !== told(votesOf(table(id)))));
}

console.log('Who did it is nowhere in a vote:');
{
  /** The same game with another solution. Everything that only the author knows has changed. */
  const otherwise = (culprit: string): Scenario => ({
    ...scenario, case: { ...scenario.case, truth: '另一个真相', murderMethod: '另一种手法', motive: '另一个动机' },
    characters: scenario.characters.map(character => ({
      ...character, isKiller: character.id === culprit, privateScript: `另一本剧本${character.id}`, secrets: ['另一个秘密'], alibi: { ...character.alibi, truth: '另一种实情' }, goals: [], knowledge: ['另一件事'],
    })),
    locations: scenario.locations.map(place => ({ ...place, clues: place.clues.map(clue => ({ ...clue, significance: `说明${culprit}是凶手` })) })),
  });
  const course = (room: Room, played = scenario): Room => say(show(show(room, 'ev_05', played), 'ev_08', played), '丙三很可疑。');
  for (const { id } of scenario.characters) {
    const played = otherwise(id);
    const isSame = tables().every(room => told(votesOf(course(room, played), played)) === told(votesOf(course(room)))) && told(votesOf(table(), played)) === told(votesOf(table()));
    check(`with ${id} as the culprit, every vote and every reason is the same`, isSame);
  }
}

console.log('What everybody was to achieve:');
{
  const played = (votes: Record<string, string>, ...onTable: string[]): Room => {
    const { room } = new Table('REVEAL');
    return { ...room, votes, publicClues: clues.filter(({ id }) => onTable.includes(id)) };
  };
  /** For each of the three, which of their goals they have reached. */
  const reached = (room: Room): string => projectRoomForPlayer(room, mini, 'p0')!.reveal!.scoreboard
    .map(({ characterId, total, objectives }) => `${characterId} ${objectives.map(({ achieved }) => (achieved ? 1 : 0)).join('')} ${total}`).join(', ');
  // 甲一: vote for the right one 3, ev_02 stays hidden 2, ev_04 comes out 1. 乙二: is not accused 3, ev_06 stays hidden 2, no
  // votes at all 1. 丙三: vote for the right one 2, 甲一 is not accused 2, ev_04 stays hidden 2.
  const caught = { p0: 'ch_b', p1: 'ch_c', 'npc:ch_c': 'ch_b' };
  const course = {
    'the culprit is caught, nothing has come out': [reached(played(caught)), 'ch_a 110 5, ch_b 010 2, ch_c 111 6'],
    'the same with the cards on the table': [reached(played(caught, 'ev_02', 'ev_04', 'ev_06')), 'ch_a 101 4, ch_b 000 0, ch_c 110 4'],
    'the wrong one is accused': [reached(played({ p0: 'ch_c', p1: 'ch_a', 'npc:ch_c': 'ch_a' })), 'ch_a 010 2, ch_b 111 6, ch_c 001 2'],
    'one vote is too many for whoever wants none': [reached(played({ p0: 'ch_b', p1: 'ch_c', 'npc:ch_c': 'ch_a' })), 'ch_a 110 5, ch_b 110 5, ch_c 011 4'],
  };
  for (const [name, [is, want]] of Object.entries(course)) check(name, is === want, is);
  const { reveal } = projectRoomForPlayer(played(caught), mini, 'p0')!;
  check('they read their own words for it', reveal!.scoreboard.every(({ characterId, objectives }) => objectives.map(({ text }) => text).join() === mini.characters.find(({ id }) => id === characterId)!.goals!.map(({ text }) => text).join()));
  const plain: Scenario = { ...mini, characters: mini.characters.map(character => ({ ...character, goals: undefined })) };
  const three = projectRoomForPlayer(played(caught), plain, 'p0')!.reveal!.scoreboard.map(({ characterId, objectives, total }) => `${characterId} ${objectives.length} ${total}`).join();
  check('a script without goals has the same three for everybody but the culprit', three === 'ch_a 3 3,ch_b 1 0,ch_c 3 2', three);
}

console.log('How they take it:');
{
  const accused = say(table(), '丙三，你在撒谎！');
  const later = say(accused, '昨晚下雨了。');
  check('whoever is accused gets nervous, and calms down step by step', [table(), accused, later, say(later, '先吃饭。')].map(room => moodOf(room, scenario, 'ch_c')).join() === '警惕,慌乱,戒备,警惕');
  check('the others do not', moodOf(accused, scenario, 'ch_b') === '警惕');
}

finish();
