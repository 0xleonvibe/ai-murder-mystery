// Free questions: routed to the script when it has an answer, improvised by the model otherwise, and answered with an
// authored excuse when the model is missing or fails. MM_FAKE_LLM stands in for the model, see lib/agents/fake-model.ts.

import { codeOf, newRequestId, playAll, wait } from './room-setup.ts';

import type { AskEvent, AskRequest } from '@/types/case';
import type { Room } from '@/types/game';

import * as rooms from '../lib/cases/room-case.ts';
import { subscribe } from '../lib/realtime/room-bus.ts';
import { streamReply } from '../lib/realtime/sse.ts';
import { connect } from '../lib/room/presence.ts';
import { removePlayer, sitDown } from '../lib/room/seats.ts';
import { getRoom } from '../lib/store/rooms.ts';
import { miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ask, inspect, meet, start, visit } from './support/game.ts';

const { askCase, openCaseRoom } = rooms;
const UNKNOWN = '今天天气不错吧';

/** A room where one suspect has been met and one card is held. */
function open(): Room {
  const room = openCaseRoom('mini-case', '甲');
  playAll(rooms, room, room.hostPlayerId, [...start, visit('sc_1'), inspect('hs_101'), meet('ch_a')]);
  return room;
}
const stored = (room: Room): Room => getRoom(room.id)!;
const thread = (room: Room) => stored(room).caseState!.threads.ch_a;
const question = (fields: Partial<AskRequest>): AskRequest => ({ requestId: newRequestId(), characterId: 'ch_a', text: '', ...fields });

/** Asks and waits for the whole answer. A refusal is returned as its code. */
async function put(room: Room, fields: Partial<AskRequest>, playerId = room.hostPlayerId): Promise<AskEvent[] | string> {
  let answer: ReturnType<typeof askCase> | undefined;
  const code = codeOf(() => { answer = askCase(room.id, playerId, question(fields)); });
  const events: AskEvent[] = [];
  await answer?.(event => events.push(event));
  return answer ? events : code;
}
const typesOf = (events: AskEvent[] | string): string => (typeof events === 'string' ? events : events.map(event => event.type).join());
function only<T extends AskEvent['type']>(events: AskEvent[] | string, type: T): Extract<AskEvent, { type: T }> {
  const found = typeof events === 'string' ? undefined : events.find(event => event.type === type);
  if (!found) throw new Error(`expected ${type}, got ${typesOf(events)}`);
  return found as Extract<AskEvent, { type: T }>;
}
const model = (behaviour: string): void => { process.env.MM_FAKE_LLM = behaviour; };

console.log('Without a model:');
{
  const room = open();
  const said = thread(room).length;
  const heard: string[] = [];
  const stop = subscribe(room.id, event => { if (event.type === 'case_changed') heard.push(`${event.kind} ${event.rev}`); });
  const requestId = newRequestId();
  const events = await put(room, { requestId, text: UNKNOWN });
  const { entry, view } = only(events, 'done');
  stop();
  const [asked, answered, advice] = thread(room).slice(said);
  check('an unknown question gets an authored excuse', typesOf(events) === 'done' && miniCase.characters[0].deflections.some(line => line.text === entry.text) && entry.improvised === true);
  check('question and answer are in the thread', asked.text === UNKNOWN && asked.speaker === 'detective' && asked.byPublicId === stored(room).players[0].publicId && answered.id === entry.id);
  check('and the assistant suggests to be more precise', advice.speaker === miniCase.assistant.id && thread(room).length === said + 3);
  check('the view belongs to the new state and everybody is told', view.rev === stored(room).rev && heard.join() === `talk ${view.rev}`);
  const again = await put(room, { requestId, text: UNKNOWN });
  check('a resend gets the same answer and is not recorded twice', only(again, 'done').entry.id === entry.id && thread(room).length === said + 3);
  const other = only(await put(room, { text: UNKNOWN }), 'done').entry;
  check('the next excuse is a different one', other.text !== entry.text);
  check('a card shown without a word gets no advice on how to ask', typesOf(await put(room, { cardId: 'ev_01' })) === 'done' && thread(room).at(-1)!.speaker === 'ch_a');

  const matched = await put(room, { text: '你是什么时候到的？' });
  const { response, topicId } = only(matched, 'authored');
  check('a question the script can answer is answered by the script', typesOf(matched) === 'authored' && topicId === 'tp_01' && response.outcome.gained.map(card => card.id).join() === 'st_01');
  const lines = thread(room).length;
  const repeated = only(await put(room, { text: '你是什么时候到的？' }), 'authored').response;
  check('asked again, it is repeated and leaves no trace', repeated.outcome.result === 'noop' && repeated.outcome.lines.length === response.outcome.lines.length && thread(room).length === lines);
}

console.log('What is not answered:');
{
  check('nobody can be questioned during the briefing', await put(openCaseRoom('mini-case', '甲'), { text: UNKNOWN }) === 'wrong_stage');
  const room = open();
  const before = JSON.stringify(stored(room));
  check('strangers and people who do not exist look the same', await put(room, { characterId: 'ch_b', text: UNKNOWN }) === 'not_available' && await put(room, { characterId: 'ch_x', text: UNKNOWN }) === 'not_available');
  check('so do cards not found yet and cards that do not exist', await put(room, { cardId: 'ev_08' }) === 'not_available' && await put(room, { cardId: 'ev_99' }) === 'not_available' && await put(room, { cardId: 'sc_1' }) === 'not_available');
  check('200 characters are the limit', await put(room, { text: '长'.repeat(201) }) === 'bad_request' && await put(room, { text: '  ' }) === 'bad_request');
  check('no seat, no answer', await put(room, { text: UNKNOWN }, 'stranger') === 'unauthenticated');
  check('none of it changed the room', JSON.stringify(stored(room)) === before);
  for (let i = 0; i < 13; i += 1) await put(room, { text: UNKNOWN });
  check('20 questions a minute have to do', await put(room, { text: UNKNOWN }) === 'rate_limited');
}

console.log('With a model:');
{
  model('reply');
  const room = open();
  const unlocked = stored(room).caseState!.unlocked.join();
  const events = await put(room, { text: UNKNOWN });
  const { entry } = only(events, 'done');
  const streamed = typeof events === 'string' ? '' : events.map(event => (event.type === 'delta' ? event.text : '')).join('');
  check('the answer arrives in pieces and then as a whole', /^emotion,(delta,)+done$/.test(typesOf(events)) && streamed === entry.text && entry.speaker === 'ch_a' && entry.emotion === 'guarded' && entry.improvised === true);
  check('it never hands anything out', stored(room).caseState!.unlocked.join() === unlocked && entry.cardIds === undefined);

  const shown = await put(room, { cardId: 'ev_01' });
  const line = thread(room).at(-2)!;
  check('a card can be shown without a word', typesOf(shown).endsWith('done') && line.text === '（出示「空底座」）' && line.cardIds?.join() === 'ev_01');
  playAll(rooms, room, room.hostPlayerId, [ask('tp_01')]);
  check('a follow-up to an answered topic is improvised', typesOf(await put(room, { text: '你是什么时候到的？' })).endsWith('done'));

  model('topic');
  const requestId = newRequestId();
  const recognised = await put(room, { requestId, text: UNKNOWN });
  const { response, topicId } = only(recognised, 'authored');
  check('a topic the model recognises follows the answer', typesOf(recognised).endsWith('done,authored') && response.outcome.result === 'ok' && stored(room).caseState!.unlocked.includes(topicId));
  check('the marker for it is never shown', !JSON.stringify(only(recognised, 'done').entry).includes(topicId));
  check('its cards arrive with the topic, not before', !only(recognised, 'done').view.suspects[0].topics.find(topic => topic.id === topicId)?.done && response.view.rev === only(recognised, 'done').view.rev + 1);
  const again = await put(room, { requestId, text: UNKNOWN });
  check('a resend gets both parts again', typesOf(again) === 'done,authored' && JSON.stringify(only(again, 'authored').response.outcome) === JSON.stringify(response.outcome) && only(again, 'done').entry.id === only(recognised, 'done').entry.id);

  for (const behaviour of ['error', 'empty', 'refuse', 'cut']) {
    model(behaviour);
    const failed = only(await put(room, { text: UNKNOWN }), 'done').entry;
    check(`a model that fails (${behaviour}) is replaced by an excuse`, miniCase.characters[0].deflections.some(deflection => deflection.text === failed.text));
  }
}

console.log('While the model is thinking:');
{
  model('slow');
  const room = open();
  const host = room.hostPlayerId;
  connect(room.id, host);
  const second = sitDown(room.id, '乙').player.id;
  const slow = put(room, { text: UNKNOWN });
  const leaving = put(room, { text: UNKNOWN }, second);
  await wait(50);
  check('one question at a time', await put(room, { text: UNKNOWN }) === 'rate_limited');
  playAll(rooms, room, host, [visit('sc_2'), inspect('hs_201')]);
  removePlayer(room.id, host, stored(room).players[1].publicId);
  const [events, orphaned] = await Promise.all([slow, leaving]);
  const { view } = only(events, 'done');
  check('what teammates find meanwhile is not lost', view.evidence.some(card => card.id === 'ev_03') && stored(room).caseState!.unlocked.includes('hs_201') && thread(room).some(line => line.text === UNKNOWN));
  check('a player who was removed gets an error', typesOf(orphaned).endsWith('error') && !typesOf(orphaned).includes('done') && thread(room).filter(line => line.text === UNKNOWN).length === 1);
  model('');
  check('afterwards the next one can be asked', typesOf(await put(room, { text: UNKNOWN })) === 'done');
}

console.log('The stream:');
{
  let finished = false;
  const produce = async (send: (event: { n: number }) => void): Promise<void> => {
    send({ n: 1 });
    await wait(1100);
    send({ n: 2 });
    finished = true;
  };
  const text = await streamReply(produce).text();
  check('a filler follows every event and bridges the silence', text === ': .\n\ndata: {"n":1}\n\n: .\n\n: .\n\ndata: {"n":2}\n\n: .\n\n');
  finished = false;
  await streamReply(produce).body!.cancel();
  await wait(1200);
  check('a reader who leaves does not stop the work', finished);
}

finish();
