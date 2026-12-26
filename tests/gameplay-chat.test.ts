// The table of a classic room: when people may talk, how the NPCs speak first, and how they answer. No language model speaks
// for them here, so they have what the script gives them to say, and now and then one that fails.

import './room-setup.ts';

import type { GamePhase, Room, Scenario } from '@/types/game';

import { FLOWS } from '../lib/game-engine/flow.ts';
import { getPhaseConfig, narrationForPhase, PHASE_NARRATIONS } from '../lib/game-engine/phase-manager.ts';
import { presentClue } from '../lib/game-engine/room-investigation.ts';
import { speakUp } from '../lib/game-engine/table-talk.ts';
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
const linesOf = (id: string): string[] => scenario.characters.find(character => character.id === id)!.lines!.map(({ text }) => text);

let ids = 0;
/** A player says something, and whoever has an answer gives it. */
async function ask(room: Room, words: string, player = 0): Promise<void> {
  const { id: playerId, assignedCharacterId: characterId } = room.players[player];
  const { currentPhase: phase } = updateRoom(room.id, current =>
    speakUp(current, current.customScenario!, { id: `line-${ids += 1}`, role: 'player', characterId, playerId, content: words, timestamp: Date.now() }))!;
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
  check('with their name, what they do, and a line of their own', [second, third].every(({ id, name, occupation }, i) =>
    lines[i].includes(name) && lines[i].includes(occupation) && linesOf(id).some(line => lines[i].endsWith(line))), lines.join(' | '));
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
  check('whoever is asked before their turn introduces themselves with the answer', answer.includes(third.occupation) && answer.endsWith('我听见走廊有人跑过去。') && speakersOf(lines).split(',').sort().join() === `${second.id},${third.id}`, lines.join(' | '));
}
{
  const room = openTable('INTRO');
  markDisconnected(room.id, room.players[0].id);
  await openPhase(room.id);
  check('nobody speaks to an empty room', linesAt(room).length === 0);
}
{
  const plain: Scenario = { ...scenario, characters: scenario.characters.map(character => ({ ...character, lines: undefined, testimony: undefined })) };
  const room = openTable('INTRO', 1, plain);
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
  const room = openTable('DISCUSSION_1');
  goTo(room, 'DISCUSSION_1');
  updateRoom(room.id, current => speakUp(current, scenario, { id: 'early', role: 'player', characterId: first.id, playerId: room.players[0].id, content: '我先说。', timestamp: 1 }));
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

console.log('Answers:');
{
  const room = openTable('DISCUSSION_1');
  await openPhase(room.id);
  let from = linesAt(room).length;
  await ask(room, `${second.name}，仓库你进去过吗？`);
  check('whoever is named answers, with what goes with the question', linesAt(room)[from + 1].startsWith(second.id) && linesAt(room)[from + 1].endsWith('我从没进过仓库。') && linesAt(room).length === from + 2, linesAt(room).slice(from).join(' | '));
  await ask(room, '那钥匙是谁管？');
  check('a player who is alone gets an answer to the next question as well', linesAt(room).at(-1)!.endsWith('仓库的钥匙一直在甲一那里。'), linesAt(room).at(-1));
  from = linesAt(room).length;
  await ask(room, `${second.name}，仓库你到底进去过没有？`);
  await ask(room, `${second.name}，仓库！`);
  const again = said(room, from).map(line => line.slice(5));
  check('nobody has more to say than the script gives them', again.every(line => /^(我说过了：|还是那句话：|刚才就说了：)我从没进过仓库。$/.test(line)) && again.length === 2, again.join(' | '));
  check('but they do not say it the same way', new Set(again).size === 2, again.join(' | '));
  from = linesAt(room).length;
  await ask(room, `${second.name}，你就是凶手。`);
  check('whoever is accused denies it', /^(不是我。|你找错人了。|这话可不能乱说。)/.test(said(room, from)[0].slice(5)), said(room, from).join(' | '));
}
for (const { id, name } of [second, third]) {
  const room = openTable('DISCUSSION_1');
  await ask(room, `${name}，你说。`);
  await ask(room, '为什么？');
  check(`「为什么？」 is meant for whoever has just spoken (${id})`, speakersOf(said(room)) === `${id},${id}`, said(room).join(' | '));
}
{
  const room = openTable('DISCUSSION_1', 2);
  const heard = listenTo(room);
  await ask(room, `玩家2是${second.name}吧？你什么时候来的？`);
  check('nobody answers for another player', linesAt(room).length === 1, linesAt(room).join(' | '));
  await ask(room, '走廊里有什么动静？');
  check('an open question gets an answer', linesAt(room).at(-1)!.endsWith('我听见走廊有人跑过去。'), linesAt(room).at(-1));
  await ask(room, '底座是怎么回事？', 1);
  await ask(room, '以前认识吗？', 1);
  check('between several players, the next one has to wait', said(room, 1).filter(line => line.startsWith(third.id)).length === 1);
  await until(() => said(room).filter(line => line.startsWith(third.id)).length > 1);
  await new Promise(resolve => setTimeout(resolve, LULL_MS));
  const answers = said(room).filter(line => line.startsWith(third.id));
  check('then the latest is answered, and only that one', answers.length === 2 && answers[1].endsWith('我以前不认识他们俩。'), answers.join(' | '));
  await ask(room, `${third.name}，你再想想。`);
  check('somebody who is named does not wait', said(room).filter(line => line.startsWith(third.id)).length === 3);
  check('and nobody has been told that they were busy', count(heard, 'npc_busy') === 0);
}
{
  const room = openTable('DISCUSSION_1', 1);
  const heard = listenTo(room);
  for (let i = 0; i < 11; i += 1) await ask(room, `${second.name}，第${i}次问你。`);
  check('after ten answers in a minute they have to think, and say so', count(heard, 'npc_done') === 10 && count(heard, 'npc_busy') === 1, `${count(heard, 'npc_done')} ${count(heard, 'npc_busy')}`);
}
{
  // 乙二 is mentioned by the clue, and 丙三 knows something about it.
  const clue = scenario.locations[0].clues[0];
  const named: Scenario = { ...scenario, locations: scenario.locations.map((place, i) => (i ? place : { ...place, clues: [{ ...clue, type: 'private', content: `空底座：${second.name}留下的指印。` }] })) };
  const room = openTable('DISCUSSION_1', 1, named);
  await openPhase(room.id);
  const show = async (): Promise<void> => {
    const { id: playerId } = room.players[0];
    updateRoom(room.id, current => presentClue({ ...current, discoveredClues: { [playerId]: named.locations[0].clues } }, named, playerId, clue.id));
    await answerRemark(room.id, { phase: 'DISCUSSION_1', words: '', characterId: first.id, clueId: clue.id });
  };
  const from = linesAt(room).length;
  await show();
  check('somebody answers a clue, whoever has something to say about it', linesAt(room).slice(from + 1).join(' | ') === `${third.id} 底座背面的标签是我贴的。`, linesAt(room).slice(from + 1).join(' | '));
  for (let i = 0; i < 2; i += 1) await answerRemark(room.id, { phase: 'DISCUSSION_1', words: '', characterId: first.id });
  const [question, defence] = linesAt(room).slice(-2);
  check('given the floor, they ask whom it names', question.startsWith(third.id) && question.includes(`「空底座」`) && question.includes(`${second.name}`) && question.endsWith('你怎么说？'), question);
  check('who answers at once', defence.startsWith(second.id) && /这说明不了什么。|跟我有关，不等于就是我做的。|就凭这个？/.test(defence), defence);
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
