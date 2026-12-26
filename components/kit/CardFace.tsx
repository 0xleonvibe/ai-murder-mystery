'use client';

import type { CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import type { CardKind, CardView, ImageAsset } from '@/types/case';

import { Dab } from './Dab';
import { Paper, type PaperProps } from './Paper';
import { Photo } from './Photo';
import { Stamp } from './Stamp';
import { Tied } from './Tied';
import { useControl } from './useControl';
import { Words } from './Words';
import { rowOf } from './wordsOf';

interface CardFaceProps {
  card: CardView;
  /** Picture of a piece of evidence. */
  asset?: ImageAsset;
  /** As high as `--card-h`; the same, but two statements side by side and as high as their words; or as wide as its container, with everything on it. */
  size: 'tray' | 'wall' | 'full';
  selected?: boolean;
  /** Position in a proof that takes several cards, shown on the selected card. */
  order?: number;
  /** Not looked at yet. */
  fresh?: boolean;
  /** Already tried here. */
  used?: boolean;
  /** Out of the light: it lies somewhere else at the moment, or cannot be used. */
  dim?: boolean;
  /** Set = cannot be drawn just now. A tap shows this text. */
  disabledReason?: string;
  onPress?: () => void;
}

const PAPERS: Record<CardKind, Pick<PaperProps, 'stock' | 'cut'>> = {
  evidence: { stock: 'kraft', cut: 'tag' },
  statement: { stock: 'paper', cut: 'strip' },
  fact: { stock: 'paper', cut: 'slip' },
};

/** Size (px) of what somebody said: few words would be lost on the strip. In steps, because every size that is new costs a frame. */
const wordSize = (letters: number) => (letters <= 14 ? 21 : letters <= 26 ? 19 : letters <= 44 ? 17 : 16);
/** The seal on what was disproved takes the place of so many letters. */
const SEAL = 4;

/** Letters of a name that go into one row of a card in the tray. */
const ROW = 6;

/** What CardFace.css has to know about the words to find the width of a card. */
function measure({ kind, title, broken }: CardView): Record<string, number> {
  const letters = [...title].length;
  if (kind === 'statement') return { '--letters': letters + (broken ? SEAL : 0), '--words': wordSize(letters) };
  const row = rowOf(title, Math.ceil(letters / ROW));
  return kind === 'evidence' ? { '--row': row } : { '--row': row, '--letters': letters, '--slack': rowOf(title, 2) - letters / 2 };
}

/** The three things a player can hold: evidence on a kraft tag, a strip of transcript, a stamped conclusion. */
export function CardFace({ card, asset, size, selected, order, fresh, used, dim, disabledReason, onPress }: CardFaceProps) {
  const control = useControl(onPress, disabledReason);
  const isFull = size === 'full';
  const props = {
    className: 'card',
    style: measure(card) as CSSProperties,
    'data-card': card.id,
    'data-kind': card.kind,
    'data-size': isFull ? size : 'tray',
    'data-wall': size === 'wall' || undefined,
    'data-long': [...card.title].length > 8 || undefined,
    'data-selected': selected || undefined,
    'data-used': used || undefined,
    'data-dim': dim || undefined,
  };
  const title = card.kind === 'statement' ? <Tied text={card.title} /> : <Words text={card.title} />;
  const face = (
    <Paper {...PAPERS[card.kind]} lift={isFull || (selected && !dim) ? 'high' : 'low'} className="card-paper">
      {card.kind === 'evidence' && <><i aria-hidden className="eyelet" /><Photo asset={asset} small={!isFull} tone="print" tilt={-1.2} className="card-photo" /></>}
      {card.kind === 'statement' && <span className="card-speaker">{card.brief}</span>}
      <span className={cn('card-title', isFull && card.kind !== 'statement' && 'woodtype')}>
        {card.broken ? <s className="struck">{title}</s> : title}
      </span>
      {isFull && card.kind !== 'statement' && <span className="card-brief"><Tied text={card.brief} /></span>}
      {card.kind === 'fact' && <Stamp kind="concluded" className="card-stamp" />}
      {card.broken && <Stamp kind="untrue" className="card-stamp" />}
      {used && <span className="card-tried"><span className="sr-only">已试过</span></span>}
      {fresh && <Dab />}
      {selected && order !== undefined && <span className="card-order brass brass-bright">{order}</span>}
    </Paper>
  );
  return onPress ? <button type="button" {...props} {...control} aria-pressed={selected}>{face}</button> : <div {...props}>{face}</div>;
}
