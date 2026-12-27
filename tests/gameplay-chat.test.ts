// The table of a classic room: when people may talk, who of the NPCs speaks first, and who answers. No language model speaks
// for them here, so they have what the script gives them to say (gameplay-lines.test.ts), and now and then one that fails.

import './room-setup.ts';

import type { ClassicPhrase } from '@/types/case';
import type { Character, CharacterTestimony, Clue, GamePhase, Room, Scenario } from '@/types/game';

import { FLOWS } from '../lib/game-engine/flow.ts';
import { getPhaseConfig, narrationForPhase, PHASE_NARRATIONS } from '../lib/game-engine/phase-manager.ts';
import { presentClue } from '../lib/game-engine/room-investigation.ts';
import { sayAloud, speakUp } from '../lib/game-engine/table-talk.ts';
import { markDisconnected, publish } from '../lib/realtime/room-bus.ts';
import type { RoomEvent } from '../lib/realtime/room-bus.ts';
import { getRoom, updateRoom } from '../lib/store/rooms.ts';
import { linesAt, listenTo, openTable, until } from './support/classic-store.ts';
import { scenario } from './support/classic.ts';
import { check, finish } from './support/check.ts';

// Eight seconds between two answers become 160 milliseconds.
process.env.MM_TABLE_PACE = '0.02';
const { answerRemark, openPhase } = await import('../lib/agents/room-group-chat.ts');

const LULL_MS = 160;
const [first, second, third] = scenario.characters;
/** What somebody says when the first claim of theirs has fallen that a detective would hear: st_04 of 乙二, st_06 of 丙三. */
const retreatOf = ({ lines = [] }: Character): string => lines.find(({ id, retreat }) => id && retreat)!.retreat!;

let ids = 0;
/** A player says something, and whoever has an answer gives it. */
async function ask(room: Room, words: string, player = 0): Promise<void> {
  const { id: playerId, assignedCharacterId: characterId } = room.players[player];
  const { currentPhase: phase } = updateRoom(room.id, current =>
    speakUp(current, { id: `line-${ids += 1}`, role: 'player', characterId, playerId, content: words, timestamp: Date.now() }))!;
  await answerRemark(room.id, { phase, words, characterId });
}
/** What the NPCs have said since there were `from` lines. */
const said = (room: Room, from = 0): string[] => linesAt(room).slice(from).filter(line => !line.startsWith(first.id));
const speakersOf = (lines: string[]): string => lines.map(line => line.slice(0, line.indexOf(' '))).join();
const count = (heard: RoomEvent[], type: RoomEvent['type']): number => heard.filter(event => event.type === type).length;
const goTo = (room: Room, phase: GamePhase): void => void updateRoom(room.id, current => ({
  ...current, currentPhase: phase, groupChatHistory: [...current.groupChatHistory, { id: `phase-${phase}`, role: 'system', content: PHASE_NARRATIONS[phase], timestamp: Date.now() }],
}));

console.log('The phases:');
check('people talk in the introductions, in the discussions and while they vote', FLOWS.standard.filter(phase => getPhaseConfig(phase).allowsChat).join() === 'INTRO,DISCUSSION_1,DISCUSSION_2,FINAL_DISCUSSION,VOTING');
const narrated: Scenario = { ...scenario, narrations: { READING: '暴风雪封了山。', INVESTIGATION_2: '去看看毒物柜。' } };
const told = (from: Scenario): string => FLOWS.standard.map(phase => narrationForPhase(phase, from)).join('|');
check('a scenario begins them in its own words, where it has any', told(narrated)
  === FLOWS.standard.map(phase => narrated.narrations?.[phase] ?? PHASE_NARRATIONS[phase]).join('|'));
check('there are words for every phase, for people', FLOWS.standard.every(phase => /^[^A-Za-z_]+。$/.test(PHASE_NARRATIONS[phase])) && new Set(Object.values(PHASE_NARRATIONS)).size === FLOWS.standard.length);
check('which fit any scenario', !/暴风雪|密室|毒物/.test(told(scenario)));

console.log('The introductions:');
{
  const room = openTable('INTRO');
  const heard = listenTo(room);
  await openPhase(room.id);
  const lines = said(room);
  check('everybody whom nobody plays introduces themselves, one after the other, without being asked', speakersOf(lines) === `${second.id},${third.id}`, lines.join(' | '));
  check('in the words of the script, and nothing else', lines.join() === [second, third].map(({ id, introduction }) => `${id} ${introduction}`).join(), lines.join(' | '));
  const spoken = heard.map(event => (event.type === 'npc_chunk' || event.type === 'npc_done' || event.type === 'npc_start' ? `${event.characterId} ${event.type}` : event.type));
  check('the players hear them word by word', [...new Set(spoken)].join() === [second, third].flatMap(({ id }) => ['npc_start', 'npc_chunk', 'npc_done'].map(type => `${id} ${type}`)).join(), spoken.join());
  const done = heard.filter(event => event.type === 'npc_done');
  check('and the finished line is what they have heard', done.every(({ messageId, message }) => message.id === messageId
    && message.content === heard.map(event => (event.type === 'npc_chunk' && event.messageId === messageId ? event.text : '')).join('')));
  await openPhase(room.id);
  check('nobody does so twice', said(room).length === 2);
}
{
  const room = openTable('INTRO');
  const opening = openPhase(room.id);
  await ask(room, `${third.name}，你听见什么没有？`);
  await opening;
  const lines = said(room);
  const [answer] = lines.filter(line => line.startsWith(third.id));
  check('whoever is asked before their turn introduces themselves with the answer', answer === `${third.id} ${third.introduction}我听见走廊有人跑过去。` && speakersOf(lines).split(',').sort().join() === `${second.id},${third.id}`, lines.join(' | '));
}
{
  const room = openTable('INTRO');
  markDisconnected(room.id, room.players[0].id);
  await openPhase(room.id);
  check('nobody speaks to an empty room', linesAt(room).length === 0);
}
/** Like a script that a host has brought along, with as little in it as there may be. */
const written = (testimony?: CharacterTestimony): Scenario =>
  ({ ...scenario, characters: scenario.characters.map(character => ({ ...character, testimony, introduction: undefined, lines: undefined, phrases: undefined, spares: undefined, goals: undefined })) });
{
  const room = openTable('INTRO', 1, written({ open: ['我爱喝茶。'], claimed: ['出事的时候我在厨房。'], admitted: ['其实我在院子里。'] }));
  await openPhase(room.id);
  check('without first words in the script: the name, what they do, and where they say they were', linesAt(room).join()
    === `${second.id} 我叫${second.name}，${second.occupation}。出事的时候我在厨房。,${third.id} ${third.name}，${third.occupation}。出事的时候我在厨房。`, linesAt(room).join());
}
{
  const room = openTable('INTRO', 1, written());
  await openPhase(room.id);
  check('without anything prepared, they say who they are', linesAt(room).join() === `${second.id} 我叫${second.name}，${second.occupation}。,${third.id} ${third.name}，${third.occupation}。`, linesAt(room).join());
  goTo(room, 'DISCUSSION_1');
  const before = linesAt(room).length;
  await openPhase(room.id);
  await ask(room, `${second.name}，你去过哪里？`);
  check('and nothing more', linesAt(room).length === before + 1);
}

console.log('The discussions:');
{
  const room = openTable('INTRO');
  await openPhase(room.id);
  goTo(room, 'DISCUSSION_1');
  const from = linesAt(room).length;
  await openPhase(room.id);
  const lines = said(room, from);
  check('two of them begin', speakersOf(lines) === `${second.id},${third.id}`, lines.join(' | '));
  check('with something that has not been said', lines.every(line => !said(room).slice(0, 2).some(earlier => earlier.endsWith(line.slice(5)))), lines.join(' | '));
  await openPhase(room.id);
  check('then it is up to the players', said(room, from).length === 2);
}
{
  const others = ['丁四', '戊五', '己六'].map((name, i): Character => ({ ...third, id: `ch_${i}`, name, introduction: `我是${name}。`, lines: undefined }));
  const room = openTable('DISCUSSION_1', 1, { ...scenario, characters: [...scenario.characters, ...others] });
  goTo(room, 'DISCUSSION_1');
  await openPhase(room.id);
  check('in a larger company as well, not all of them do so', said(room, 1).length === 3 && new Set(speakersOf(said(room, 1)).split(',')).size === 3, said(room, 1).join(' | '));
}
{
  const room = openTable('DISCUSSION_1');
  goTo(room, 'DISCUSSION_1');
  updateRoom(room.id, current => speakUp(current, { id: 'early', role: 'player', characterId: first.id, playerId: room.players[0].id, content: '我先说。', timestamp: 1 }));
  await openPhase(room.id);
  check('nobody does so after a player has', linesAt(room).length === 2, linesAt(room).join(' | '));
  goTo(room, 'VOTING');
  await openPhase(room.id);
  check('nor while people vote', linesAt(room).length === 3);
}
{
  const room = openTable('INTRO');
  const heard = listenTo(room);
  const opening = openPhase(room.id);
  await until(() => count(heard, 'npc_chunk') > 1);
  goTo(room, 'DISCUSSION_1');
  publish(room.id, { type: 'phase_change', phase: 'DISCUSSION_1', round: 1 });
  const words = (heard.findLast(event => event.type === 'npc_start') as { messageId: string }).messageId;
  await opening;
  check('a phase that ends cuts them short', !getRoom(room.id)!.groupChatHistory.some(({ id }) => id === words)
    && !heard.slice(heard.findIndex(({ type }) => type === 'phase_change')).some(event => 'messageId' in event && event.messageId === words));
  check('and they begin the next one', speakersOf(linesAt(room).slice(1)) === `${second.id},${third.id}`, linesAt(room).join(' | '));
}

/** What somebody says for a phrase of theirs, in one of the ways they have for it. */
const isPhrase = (line: string, id: string, kind: ClassicPhrase, name = '', clue = ''): boolean => scenario.characters.find(person => person.id === id)!.phrases![kind]
  .some(phrase => line === `${id} ${phrase.replaceAll('{name}', name).replaceAll('{clue}', clue)}`);
/** A discussion in which everybody has said who they are. */
const openDiscussion = (humans = 1, played = scenario): Room => {
  const { id } = openTable('DISCUSSION_1', humans, played);
  return updateRoom(id, room => sayAloud(room, ...scenario.characters.slice(humans).map(({ id: characterId, introduction }) => ({ id: `intro-${characterId}`, role: 'npc' as const, characterId, content: introduction!, timestamp: 1 }))))!;
};
const cluesNamed = (...clueIds: string[]): Clue[] => scenario.locations.flatMap(({ clues }) => clues).filter(({ id }) => clueIds.includes(id));

console.log('Answers:');
{
  const room = openDiscussion();
  let from = linesAt(room).length;
  await ask(room, `${second.name}，仓库你进去过吗？`);
  check('whoever is spoken to answers, and nobody else', said(room, from).join() === `${second.id} 我从没进过仓库。`, said(room, from).join(' | '));
  await ask(room, '那钥匙是谁管？');
  check('a player who is alone gets an answer to the next question as well', linesAt(room).at(-1) === `${second.id} 仓库的钥匙一直在甲一那里。`, linesAt(room).at(-1));
  from = linesAt(room).length;
  await ask(room, `${second.name}，仓库你到底进去过没有？`);
  await ask(room, `${second.name}，仓库！`);
  const again = said(room, from);
  check('nobody has more to say than the script gives them', again.length === 2 && again.every(line => second.phrases!.again.some(words => line === `${second.id} ${words}我从没进过仓库。`)), again.join(' | '));
  check('but they do not say it the same way', new Set(again).size === 2, again.join(' | '));
  from = linesAt(room).length;
  await ask(room, `${second.name}，你就是凶手。`);
  check('whoever is accused denies it', said(room, from).length === 1 && isPhrase(said(room, from)[0], second.id, 'deny'), said(room, from).join(' | '));
}
for (const [{ id, name }, words] of [[second, '仓库你进去过吗？'], [third, '你听见什么没有？']] as const) {
  const room = openDiscussion();
  const from = linesAt(room).length;
  await ask(room, `${name}，${words}`);
  await ask(room, '为什么？');
  check(`「为什么？」 is meant for whoever has just spoken (${id})`, speakersOf(said(room, from)) === `${id},${id}`, said(room, from).join(' | '));
}
{
  // Nobody but 丙三 has said who they are.
  const room = openTable('DISCUSSION_1');
  await ask(room, `${third.name}，你听见什么没有？`);
  await ask(room, '真的？');
  check('even if somebody else has something new to say', speakersOf(said(room)) === `${third.id},${third.id}` && isPhrase(said(room)[1], third.id, 'dodge'), said(room).join(' | '));
  await ask(room, '大家还有什么要说的吗？');
  check('unless everybody is asked', linesAt(room).at(-1) === `${second.id} ${second.introduction}`, linesAt(room).at(-1));
}
{
  const room = openDiscussion(2);
  const heard = listenTo(room);
  const from = linesAt(room).length;
  await ask(room, `玩家2是${second.name}吧？你什么时候来的？`);
  check('nobody answers for another player', linesAt(room).length === from + 1, linesAt(room).join(' | '));
  await ask(room, '走廊里有什么动静？');
  check('an open question gets an answer', linesAt(room).at(-1) === `${third.id} 我听见走廊有人跑过去。`, linesAt(room).at(-1));
  await ask(room, '底座是怎么回事？', 1);
  await ask(room, '以前认识吗？', 1);
  const answers = (): string[] => said(room, from).filter(line => line.startsWith(third.id));
  check('between several players, the next one has to wait', answers().length === 1);
  await until(() => answers().length > 1);
  await new Promise(resolve => setTimeout(resolve, LULL_MS));
  check('then the latest is answered, and only that one', answers().length === 2 && answers()[1] === `${third.id} 我以前不认识他们俩。`, answers().join(' | '));
  await ask(room, `${third.name}，你再想想。`);
  check('somebody who is named does not wait', answers().length === 3);
  check('and nobody has been told that they were busy', count(heard, 'npc_busy') === 0);
}
{
  const room = openTable('DISCUSSION_1', 1);
  const heard = listenTo(room);
  for (let i = 0; i < 11; i += 1) await ask(room, `${second.name}，第${i}次问你。`);
  check('after ten answers in a minute they have to think, and say so', count(heard, 'npc_done') === 10 && count(heard, 'npc_busy') === 1, `${count(heard, 'npc_done')} ${count(heard, 'npc_busy')}`);
}

console.log('Clues on the table:');
{
  const room = openDiscussion();
  const { id: playerId } = room.players[0];
  /** The player lays a clue out of the own notebook on the table. What comes of it: */
  const show = async (clueId: string): Promise<string[]> => {
    const from = linesAt(room).length;
    updateRoom(room.id, current => presentClue({ ...current, discoveredClues: { [playerId]: cluesNamed(clueId) } }, playerId, clueId));
    await answerRemark(room.id, { phase: 'DISCUSSION_1', words: '', characterId: first.id, clueId });
    return linesAt(room).slice(from + 1);
  };
  const about = await show('ev_01');
  check('somebody answers a clue, whoever has something to say about it', about.join() === `${third.id} 底座背面的标签是我贴的。`, about.join(' | '));
  const forced = await show('ev_06');
  check('whoever has told something else gives way at once', forced.join() === `${second.id} ${retreatOf(second)}`, forced.join(' | '));
  const asked = await show('ev_02');
  check('one of them asks the player whom it is about', asked.length === 1 && [second, third].some(({ id }) => isPhrase(asked[0], id, 'ask', first.name, '签到簿')), asked.join(' | '));
}
{
  const room = openDiscussion();
  goTo(room, 'DISCUSSION_2');
  updateRoom(room.id, current => ({ ...current, publicClues: cluesNamed('ev_08') }));
  const from = linesAt(room).length;
  await openPhase(room.id);
  const lines = linesAt(room).slice(from);
  check('what was found meanwhile is what they begin with', isPhrase(lines[0], second.id, 'ask', third.name, '盒子'), lines.join(' | '));
  check('and whoever is asked answers at once', lines.slice(1).join() === `${third.id} ${retreatOf(third)}`, lines.join(' | '));
}
{
  const room = openDiscussion();
  goTo(room, 'DISCUSSION_2');
  updateRoom(room.id, current => ({ ...current, publicClues: cluesNamed('ev_05') }));
  const from = linesAt(room).length;
  await openPhase(room.id);
  check('whoever has to give way speaks first of that, and says what it is about', linesAt(room)[from] === `${second.id} 「木箱」的事，我自己说。${retreatOf(second)}`, linesAt(room).slice(from).join(' | '));
}
{
  // ev_05 breaks a claim of 乙二, and here one of 丙三 as well.
  const room = openDiscussion(1, { ...scenario, characters: scenario.characters.map(person => (person.id === third.id ? { ...person, lines: person.lines!.map(line => (line.retreat ? { ...line, brokenBy: [['ev_05']] } : line)) } : person)) });
  const { id: playerId } = room.players[0];
  const from = linesAt(room).length;
  updateRoom(room.id, current => presentClue({ ...current, discoveredClues: { [playerId]: cluesNamed('ev_05') } }, playerId, 'ev_05'));
  await answerRemark(room.id, { phase: 'DISCUSSION_1', words: '', characterId: first.id, clueId: 'ev_05' });
  const atOnce = linesAt(room).slice(from + 1);
  await answerRemark(room.id, { phase: 'DISCUSSION_1', words: '', characterId: first.id });
  const later = linesAt(room).slice(from + 1 + atOnce.length);
  const isBack = (line: string, { id }: Character, retreat: string): boolean => line.startsWith(`${id} `) && line.endsWith(retreat);
  const [quick, slow] = isBack(atOnce[0], second, retreatOf(second)) ? [second, third] : [third, second];
  check('when a clue breaks the claims of two people, one of them gives way at once', atOnce.join() === `${quick.id} ${retreatOf(quick)}`, atOnce.join(' | '));
  check('and the other at the next occasion', isBack(later[0], slow, retreatOf(slow)), later.join(' | '));
}

console.log('A model that fails:');
{
  process.env.MM_FAKE_LLM = 'error';
  const { warn } = console;
  console.warn = () => {};
  const room = openTable('DISCUSSION_1', 2);
  const heard = listenTo(room);
  await ask(room, '仓库是谁的？');
  check('nothing is kept of the answer', linesAt(room).length === 1 && count(heard, 'npc_error') === 1 && count(heard, 'npc_done') === 0, `${linesAt(room).join(' | ')} ${heard.map(({ type }) => type).join()}`);
  await ask(room, '仓库是谁的？');
  check('whoever asks again at once is not kept waiting', count(heard, 'npc_start') === 2);
  process.env.MM_FAKE_LLM = 'reply';
  await ask(room, '仓库是谁的？');
  check('and gets the answer when it is back', linesAt(room).at(-1)!.startsWith(third.id) && count(heard, 'npc_done') === 1, linesAt(room).at(-1));
  process.env.MM_FAKE_LLM = 'error';
  const silent = openTable('INTRO');
  await openPhase(silent.id);
  check('nobody is left without an introduction', speakersOf(said(silent)) === `${second.id},${third.id}`, said(silent).join(' | '));
  console.warn = warn;
  delete process.env.MM_FAKE_LLM;
}

finish();
