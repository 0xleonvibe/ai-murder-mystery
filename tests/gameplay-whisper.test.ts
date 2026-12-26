// Private talk in a classic room. A question is kept before it is answered, and however often a page sends it again after a
// broken connection, it is asked once and answered once. Nobody else gets to know a word of it.

import { codeOf } from './room-setup.ts';

import type { ChatMessage, PlayerRoomView, Room, Scenario } from '@/types/game';

import { askInPrivate } from '../lib/agents/private-talk.ts';
import { speakUp, writeInPrivate } from '../lib/game-engine/table-talk.ts';
import { Refusal } from '../lib/room/errors.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { getRoom, updateRoom } from '../lib/store/rooms.ts';
import { linesAt, listenTo, openTable } from './support/classic-store.ts';
import { scenario } from './support/classic.ts';
import { check, finish } from './support/check.ts';

const [first, second, third] = scenario.characters;

const lineTo = (room: Room, characterId: string, id: string, content: string, player = 0): ChatMessage =>
  ({ id, role: 'player', characterId, playerId: room.players[player].id, content, timestamp: Date.now() });

/** What becomes of a question: 'ok', or the code of the refusal. */
async function ask(room: Room, characterId: string, id: string, words: string, played: Scenario = scenario): Promise<string> {
  try {
    await askInPrivate(room.id, played, room.players[0], characterId, lineTo(room, characterId, id, words));
    return 'ok';
  } catch (cause) {
    if (cause instanceof Refusal) return cause.problem.code;
    throw cause;
  }
}
const viewOf = (room: Room, player = 0): PlayerRoomView => projectRoomForPlayer(getRoom(room.id)!, scenario, room.players[player].id)!;
const threadOf = (room: Room, characterId: string, player = 0): string[] =>
  (viewOf(room, player).room.yourPrivateChats[characterId] ?? []).map(({ role, content }) => `${role} ${content}`);

console.log('One question, one answer:');
{
  const room = openTable('DISCUSSION_1');
  const answered = ask(room, second.id, 'q1', '仓库你进去过吗？');
  check('the question is there at once, and so is who has to answer it', threadOf(room, second.id).join() === 'player 仓库你进去过吗？' && viewOf(room).room.awaiting === second.id);
  const heard = listenTo(room);
  check('a second one has to wait', await ask(room, third.id, 'q2', '你听见什么？') === 'rate_limited' && threadOf(room, third.id).length === 0);
  const [same, original] = await Promise.all([ask(room, second.id, 'q1', '仓库你进去过吗？'), answered]);
  check('sent again meanwhile, it waits for the same answer', same === 'ok' && original === 'ok' && threadOf(room, second.id).join() === 'player 仓库你进去过吗？,npc 我从没进过仓库。', threadOf(room, second.id).join());
  check('sent again later, nothing happens', await ask(room, second.id, 'q1', '仓库你进去过吗？') === 'ok' && threadOf(room, second.id).length === 2);
  check('then nobody is waited for', viewOf(room).room.awaiting === undefined);
  check('the others only hear that something has changed', heard.map(event => JSON.stringify(event)).join() === '{"type":"room_state"}', JSON.stringify(heard));
  check('and those who remember what is said at the table know nothing of it', linesAt(room).length === 0 && Object.values(getRoom(room.id)!.characterMemories).every(({ conversations }) => conversations.length === 0));
}
{
  const room = openTable('DISCUSSION_1');
  updateRoom(room.id, current => writeInPrivate(current, lineTo(room, second.id, 'q1', '钥匙谁管？')));
  check('a question that a restart has left without an answer gets one, and is not kept twice', await ask(room, second.id, 'q1', '钥匙谁管？') === 'ok'
    && threadOf(room, second.id).join() === 'player 钥匙谁管？,npc 仓库的钥匙一直在甲一那里。', threadOf(room, second.id).join());
}
{
  const room = openTable('DISCUSSION_1');
  process.env.MM_FAKE_LLM = 'error';
  const { warn } = console;
  console.warn = () => {};
  check('without an answer, the question goes back to whoever has asked it', await ask(room, second.id, 'q1', '仓库你进去过吗？') === 'no_answer' && threadOf(room, second.id).length === 0 && viewOf(room).room.awaiting === undefined);
  process.env.MM_FAKE_LLM = 'reply';
  check('who can ask it again at once', await ask(room, second.id, 'q1', '仓库你进去过吗？') === 'ok' && threadOf(room, second.id).length === 2);
  console.warn = warn;
  delete process.env.MM_FAKE_LLM;
}

console.log('What they say without a model:');
{
  const room = openTable('DISCUSSION_1');
  updateRoom(room.id, current => speakUp(current, scenario, { id: 'aloud', role: 'npc', characterId: second.id, content: '我从没进过仓库。', timestamp: 1 }));
  await ask(room, second.id, 'q1', '你还知道什么？');
  check('something that this player has not heard yet', threadOf(room, second.id).at(-1)!.endsWith('仓库的钥匙一直在甲一那里。'), threadOf(room, second.id).at(-1));
  await ask(room, second.id, 'q2', '还有呢？');
  await ask(room, second.id, 'q3', '没有别的了？');
  const [one, other] = [threadOf(room, second.id)[3], threadOf(room, second.id)[5]];
  check('until nothing is left, which they say in more than one way', one !== other && [one, other].every(line => !/仓库|甲一|六点/.test(line)), `${one} | ${other}`);
}
{
  const room = openTable('DISCUSSION_1');
  const [base] = scenario.locations[0].clues;
  await ask(room, third.id, 'q1', '底座背面是怎么回事？');
  const before = threadOf(room, third.id).at(-1)!;
  updateRoom(room.id, current => ({ ...current, discoveredClues: { [room.players[0].id]: [base] } }));
  await ask(room, third.id, 'q2', '底座背面是怎么回事？');
  check('what they only admit to somebody with the evidence, they say to whoever has it', !before.includes('标签') && threadOf(room, third.id).at(-1)!.endsWith('底座背面的标签是我贴的。'), `${before} | ${threadOf(room, third.id).at(-1)}`);
}
{
  const plain: Scenario = { ...scenario, characters: scenario.characters.map(character => ({ ...character, lines: undefined, testimony: undefined })) };
  const room = openTable('DISCUSSION_1', 1, plain);
  check('somebody without anything to say is not asked in vain', await ask(room, second.id, 'q1', '你好？', plain) === 'not_available' && threadOf(room, second.id).length === 0);
}

console.log('Between two players:');
{
  const room = openTable('DISCUSSION_1', 2);
  const line = lineTo(room, second.id, 'w1', '我们联手吧。');
  for (let i = 0; i < 2; i += 1) updateRoom(room.id, current => writeInPrivate(current, line));
  check('sent twice, a line is kept once, and both of them read it', threadOf(room, second.id).join() === 'player 我们联手吧。' && threadOf(room, first.id, 1).join() === 'player 我们联手吧。');
  updateRoom(room.id, current => ({ ...current, currentPhase: 'INVESTIGATION_1' }));
  check('while people search, nobody whispers', codeOf(() => updateRoom(room.id, current => writeInPrivate(current, lineTo(room, second.id, 'w2', '听得见吗？')))) === 'wrong_stage'
    && await ask(room, third.id, 'q1', '听得见吗？') === 'wrong_stage');
}

finish();
