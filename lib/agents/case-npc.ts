// Improvised answers of the suspects in detective mode. Everything that matters is authored; this only fills the gaps.

import type { CaseFile, CaseState, Emotion, Id } from '@/types/case';

import { generateReply, isLLMConfigured } from './llm-provider.ts';
import type { LLMFailure } from './llm-provider.ts';
import { SPOKEN_EMOTIONS, buildCasePrompt } from './prompts/case-npc.ts';
import { filterMarkers } from './reply-markers.ts';

/** The caller has checked that the players have met this suspect and hold the card. */
export interface ImproviseInput {
  file: CaseFile;
  state: CaseState;
  characterId: Id;
  /** What the player typed; may be empty when a card is shown. */
  question: string;
  cardId?: Id;
}

export type ImproviseEvent = { type: 'emotion'; emotion: Emotion } | { type: 'delta'; text: string };

export type ImproviseResult =
  /** `topicId`: the model recognised an authored topic the player was really asking about. */
  | { ok: true; text: string; emotion?: Emotion; topicId?: Id }
  | { ok: false; reason: LLMFailure };

export function llmMode(): 'live' | 'offline' {
  return isLLMConfigured() ? 'live' : 'offline';
}

/**
 * Never throws, provided that `onEvent` does not. `onEvent` may be called before a failure: the caller then replaces
 * what was shown.
 */
export async function improvise(input: ImproviseInput, onEvent: (event: ImproviseEvent) => void): Promise<ImproviseResult> {
  const { system, messages, topicIds } = buildCasePrompt(input);
  let text = '';
  let blanks = '';
  let emotion: Emotion | undefined;
  let topicId: Id | undefined;
  const filter = filterMarkers(new Set([...SPOKEN_EMOTIONS, ...topicIds]), {
    marker(marker) {
      if (topicIds.includes(marker)) {
        topicId = marker;
      } else {
        emotion = marker as Emotion;
        onEvent({ type: 'emotion', emotion });
      }
    },
    text(piece) {
      // Blanks wait for the word after them: next to a marker they belong to nobody.
      const rest = text ? blanks + piece : piece.replace(/^[\s:：]+/, '');
      const spoken = rest.trimEnd();
      blanks = rest.slice(spoken.length);
      if (!spoken) return;
      text += spoken;
      onEvent({ type: 'delta', text: spoken });
    },
  });
  const reply = await generateReply({ system, messages }, filter.push);
  if (!reply.ok) return reply;
  filter.end();
  return text ? { ok: true, text, emotion, topicId } : { ok: false, reason: 'empty' };
}
