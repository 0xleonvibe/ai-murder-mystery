import type { CSSProperties } from 'react';

import type { CardKind, CardView, ImageAsset } from '@/types/case';

import { Paper, type PaperProps } from '../Paper';
import { Photo } from '../Photo';
import { Pin } from '../Pin';
import { Stamp } from '../Stamp';
import { Words } from '../Words';
import { rowOf } from '../wordsOf';
import './Proof.css';

interface ProofProps {
  card: CardView;
  /** Of a piece of evidence. Without it the name stands alone. */
  photo?: ImageAsset;
}

const PAPERS: Record<CardKind, Pick<PaperProps, 'stock' | 'cut'>> = {
  evidence: { stock: 'kraft', cut: 'tag' },
  statement: { cut: 'strip' },
  fact: { cut: 'slip' },
};

/** A card pinned to a page, laid out to be known at a glance and not to be studied: its name, in wood type, comes first. */
export function Proof({ card: { kind, title, brief }, photo }: ProofProps) {
  const letters = [...title].length;
  const lines = letters > 12 ? 3 : letters > 5 ? 2 : 1;
  return (
    <Paper {...PAPERS[kind]} lift="low" className="proof" data-kind={kind}>
      {kind === 'statement' ? (
        <>
          <b className="proof-speaker">{brief}</b>
          <p className="proof-words">{title}</p>
        </>
      ) : (
        <p className="proof-name woodtype" style={{ '--lines': lines, '--per-line': rowOf(title, lines) } as CSSProperties}><Words text={title} /></p>
      )}
      {photo && <Photo small asset={photo} tone="print" tilt={1} className="proof-photo" />}
      {kind === 'fact' && <Stamp kind="concluded" />}
      <Pin />
    </Paper>
  );
}
