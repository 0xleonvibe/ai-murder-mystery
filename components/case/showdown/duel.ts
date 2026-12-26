// 对决 as it lies on the table. The view is ahead of what the player sees: a round stays on the table until everything
// about it has been shown, no matter who decided it.

import type { ActionOutcome, CardView, DialogueLine, Id, ShowdownView } from '@/types/case';

export interface Throw {
  card: CardView;
  /** Where the card was drawn, and where it hits, in px of the screen. */
  from: DOMRect;
  to: DOMRect;
  /** What has become of it. `holding`: it has torn the rebuttal. `back`: it did not count. */
  fate: 'flying' | 'lying' | 'holding' | 'knocked' | 'back';
}

export interface Duel {
  round: ShowdownView | null;
  misses: number;
  /** How much of `showdown.said` is known here. */
  known: number;
  /** What somebody else has brought out of the culprit. */
  news: { id: string; lines: DialogueLine[] } | null;
  thrown: Throw | null;
  /** The rebuttal is being torn. */
  ripping: boolean;
  /** The round whose rebuttal was torn last. */
  torn: Id | null;
}

/** The next step towards what the view says. The same duel if there is none, or if something still lies in the way. */
export function catchUp(duel: Duel, showdown: ShowdownView): Duel {
  const { round, known, news, thrown, ripping, torn } = duel;
  if (showdown === round || news || thrown || ripping) return duel;
  if (round && round.roundId !== showdown.roundId && torn !== round.roundId) return { ...duel, ripping: true }; // a teammate had the right card
  if (known < showdown.said.length) return { ...duel, news: { id: `said-${known}`, lines: showdown.said.slice(known) }, known: showdown.said.length };
  return { ...duel, round: showdown, misses: showdown.misses };
}

/** What becomes of the thrown card. `outcome`: null without an answer. `showdown`: the newest there is, with this throw. */
export function settle(duel: Duel, outcome: ActionOutcome | null, showdown: ShowdownView): Duel {
  const { thrown, known, misses } = duel;
  if (!thrown) return duel;
  if (outcome?.result === 'ok') return { ...duel, thrown: { ...thrown, fate: 'holding' }, ripping: true, known: known + outcome.lines.length };
  if (outcome?.result !== 'miss') return { ...duel, thrown: { ...thrown, fate: 'back' } };
  // The mistake that ends the duel is in no view of it any more.
  return { ...duel, thrown: { ...thrown, fate: 'knocked' }, misses: showdown.misses > misses ? showdown.misses : showdown.lives };
}

/** The pieces are gone, and the card with them. */
export const clear = (duel: Duel): Duel => ({ ...duel, thrown: null, ripping: false, torn: duel.round?.roundId ?? null });
