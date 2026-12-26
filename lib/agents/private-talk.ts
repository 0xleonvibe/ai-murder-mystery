// A player takes an NPC aside. The question is kept, and shown, before it is answered: that takes a while, and a page that
// was closed in the meantime finds both when it comes back.

import { randomUUID } from 'node:crypto';

import type { ChatMessage, Player, Scenario } from '@/types/game';

import { requirePhase } from '../game-engine/phase-gate.ts';
import { sayInPrivate, takeBack, threadKey } from '../game-engine/table-talk.ts';
import { publish } from '../realtime/room-bus.ts';
import { Refusal, roomNotFound } from '../room/errors.ts';
import { refuseQuestion, whileAsking } from '../room/questions.ts';
import { changeRoom, updateRoom } from '../store/rooms.ts';
import { answerInPrivate } from './npc-agent.ts';
import { standInsOf } from './stand-ins.ts';

/** Answers on their way, by the id of the question. A page that has lost its connection asks for the same one again. */
const answers = new Map<string, Promise<void>>();

/** Resolves once the answer is in the thread. `question` may have been asked before, by its id. */
export function askInPrivate(roomId: string, scenario: Scenario, player: Player, characterId: string, question: ChatMessage): Promise<void> {
  const answer = answers.get(question.id) ?? ask(roomId, scenario, player, characterId, question).finally(() => answers.delete(question.id));
  answers.set(question.id, answer);
  return answer;
}

async function ask(roomId: string, scenario: Scenario, player: Player, characterId: string, question: ChatMessage): Promise<void> {
  const thread = threadKey(player.id, characterId);
  const asked = changeRoom<'answered'>(roomId, room => {
    requirePhase(room, 'allowsChat');
    const lines = room.privateChats[thread] ?? [];
    const at = lines.findIndex(({ id }) => id === question.id);
    if (at >= 0 && at < lines.length - 1) return { next: null, result: 'answered' };
    if (standInsOf(scenario) === 'vote') throw new Refusal('not_available', '没有人演的角色，这一局只作介绍和投票。');
    const wait = refuseQuestion(player.id);
    if (wait) throw new Refusal('rate_limited', wait);
    return { next: at < 0 ? sayInPrivate(room, thread, question) : null };
  });
  if (!asked) throw roomNotFound();
  if (asked.result === 'answered') return;

  const answering = whileAsking(player.id, characterId, () => answerInPrivate(asked.room, scenario, characterId, question));
  // Everybody hears this, so it does not say who has been asked.
  publish(roomId, { type: 'room_state' });
  const words = await answering;
  updateRoom(roomId, room => (words
    ? sayInPrivate(room, thread, { id: randomUUID(), role: 'npc', characterId, content: words, timestamp: Date.now() })
    : takeBack(room, thread, question.id)));
  publish(roomId, { type: 'room_state' });
  if (!words) throw new Refusal('no_answer', '没有答上来，再问一次试试。');
}
