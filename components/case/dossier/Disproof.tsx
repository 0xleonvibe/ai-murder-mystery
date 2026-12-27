'use client';

import { Stamp, Tied } from '@/components/kit';
import type { CardView } from '@/types/case';

import { cardsOf } from '../talk/lines';
import { useView } from '../useView';
import './Disproof.css';

/** Below a statement that was not true: the stamp, and the card that gave it away. */
export function Disproof({ of: { brokenWith } }: { of: CardView }) {
  const card = cardsOf(useView()).find(({ id }) => id === brokenWith);
  return (
    <p className="disproof">
      <Stamp kind="untrue" className="-my-[5px]" />
      <Tied text={card ? `被${card.kind === 'statement' ? `${card.brief}的话` : ''}「${card.title}」拆穿` : '已经拆穿'} />
    </p>
  );
}
