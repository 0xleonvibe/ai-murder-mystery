// Routes a typed question to an authored topic, so that anything the script can answer is answered by the script.

import type { CaseFile, CaseState, Id } from '@/types/case';

import { isAvailable } from './rules.ts';
import { actOf, hasIn } from './state.ts';

export const normalise = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

export interface TopicMatch {
  topicId: Id;
  /** Already asked before; the caller may prefer to improvise a follow-up. */
  asked: boolean;
}

/** Best available topic for the text, or null when no keyword occurs in it. Longer and more keywords win. */
export function matchTopic(file: CaseFile, state: CaseState, characterId: Id, text: string): TopicMatch | null {
  const typed = normalise(text);
  if (typed.length < 2) return null;
  const has = hasIn(state);
  const act = actOf(state, file);
  let best: { topicId: Id; asked: boolean; score: number } | null = null;
  for (const topic of file.topics) {
    if (topic.characterId !== characterId || !isAvailable(topic, has, act)) continue;
    const words = new Set([topic.label, ...topic.keywords].map(normalise).filter(word => word.length >= 2));
    let score = normalise(topic.question) === typed ? 100 : 0;
    for (const word of words) if (typed.includes(word)) score += word.length;
    if (!score) continue;
    const asked = has(topic.id);
    // A new topic beats an old one unless the old one fits clearly better.
    const weighted = asked ? score * 0.5 : score;
    if (!best || weighted > best.score) best = { topicId: topic.id, asked, score: weighted };
  }
  return best && { topicId: best.topicId, asked: best.asked };
}
