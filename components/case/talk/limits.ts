import type { CaseView, SuspectView } from '@/types/case';

import { cardsOf, wordsOf } from './lines.ts';
import { pronoun } from './words.ts';

/** Why something cannot be done right now, and what would help. undefined: it can be done. */
export interface Limits {
  show?: string;
  /** 拆穿, from the first step on. */
  break?: string;
  /** 当面对质, the last step. */
  confront?: string;
}

export function limitsOf(view: CaseView, person: SuspectView): Limits {
  const { credibility, case: { assistant } } = view;
  const them = pronoun(person), cards = cardsOf(view), words = wordsOf(view, person.id);
  const confront = credibility ? undefined : `${assistant.name}：没人信你的话了。找到新的东西，或者找我要一次提示，信誉就能回到两格`;
  const speechless = words.some(({ broken }) => !broken) ? undefined
    : words.length ? `${them}记录在案的话都拆穿了。再问问别的`
    : `${them}还没说过能记录在案的话。先问几个话题`;
  return {
    show: cards.length ? undefined : '手里还没有东西。先去现场找找',
    // One of the cards is the sentence itself.
    break: confront ?? speechless ?? (cards.length > 1 ? undefined : '手里还没有别的东西。先去现场找找'),
    confront,
  };
}
