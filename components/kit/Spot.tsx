import type { CSSProperties } from 'react';

import { formalNumeral } from '@/lib/numerals';

interface SpotProps {
  /** `hidden` shows nothing until it glints, `seen` has a ring in red pencil round it, `taken` a numbered card in its place. */
  state: 'hidden' | 'seen' | 'taken';
  /** Its place in the scene, from 1. It is written on the card, and no two rings are drawn alike. */
  number: number;
  /** Count it up to let a hidden place glint once. The scene decides which one and when. */
  glint?: number;
  /** The lamp is held up, or the player always wants to see them. */
  lit?: boolean;
}

/** 可疑处: what can be seen of a suspicious place in a painting. Fills the button that stands there. */
export function Spot({ state, number, glint = 0, lit }: SpotProps) {
  return (
    <span aria-hidden className="spot" data-state={state} data-lit={lit || undefined} style={{ '--number': number } as CSSProperties}>
      {state === 'hidden' && <i key={glint} className="spot-star" data-glint={glint > 0 || undefined} />}
      {state === 'taken' && <b>{formalNumeral(number)}</b>}
    </span>
  );
}
