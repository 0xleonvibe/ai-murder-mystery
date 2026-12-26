// Questions that may go to the language model. A player gets one answered at a time, and no more than 20 a minute.

import { RateLimit } from './rate-limit.ts';

const limit = new RateLimit(20, 60_000);

/** Whom each player is waiting for right now. Not every route shares its modules with the others, hence the global. */
const asking: Map<string, string> = ((globalThis as { __asking?: Map<string, string> }).__asking ??= new Map());

/** The character who still owes this player an answer. */
export const awaitedBy = (playerId: string): string | undefined => asking.get(playerId);

/** Counts a question, or returns what to tell the player who has to wait with it. */
export function refuseQuestion(playerId: string): string | undefined {
  if (asking.has(playerId)) {
    return '上一个问题还没答完。';
  }
  return limit.allow(playerId) ? undefined : '问得太快了，等几秒再问。';
}

/** Runs the answer of a character to a question that was not refused. Until it is done, the next one is. */
export async function whileAsking<T>(playerId: string, characterId: string, answer: () => Promise<T>): Promise<T> {
  asking.set(playerId, characterId);
  try {
    return await answer();
  } finally {
    asking.delete(playerId);
  }
}
