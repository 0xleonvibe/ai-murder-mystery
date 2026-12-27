'use client';

import { Paper, Photo, ScrollFade, Stamp, Tied, Words } from '@/components/kit';
import { cn } from '@/lib/utils';
import type { CardView, EvidenceView } from '@/types/case';

import { Disproof } from '../dossier/Disproof';
import { useView } from '../useView';
import './Reading.css';

/** All there is to read on a card, for as long as it is held. */
export function Reading({ card }: { card: CardView }) {
  const thing = useView().evidence.find(({ id }) => id === card.id);
  return (
    <Paper stock={thing && !thing.document ? 'kraft' : 'paper'} cut={card.kind === 'fact' ? 'slip' : 'sheet'} lift="high" className={cn('board-reading', card.kind === 'fact' && 'board-reading-fact')}>
      <ScrollFade className="board-reading-text">
        {card.kind === 'statement' && <Statement statement={card} />}
        {card.kind === 'fact' && <Fact fact={card} />}
        {thing && <Thing evidence={thing} />}
      </ScrollFade>
    </Paper>
  );
}

function Fact({ fact: { title, brief } }: { fact: CardView }) {
  return (
    <>
      <h3 className="woodtype text-head"><Words text={title} /></h3>
      <p><Tied text={brief} /></p>
      <Stamp kind="concluded" className="board-reading-stamp" />
    </>
  );
}

function Statement({ statement }: { statement: CardView }) {
  const words = <Tied text={statement.title} />;
  return (
    <>
      <p className="board-reading-head"><b>{statement.brief}</b>{statement.time && <span>说的是 {statement.time}</span>}</p>
      <p className="board-reading-words">{statement.broken ? <s className="struck">{words}</s> : words}</p>
      {statement.broken && <Disproof of={statement} />}
    </>
  );
}

/** Of a document only the words matter here, so they get the whole width. */
function Thing({ evidence: { id, title, text, document, points } }: { evidence: EvidenceView }) {
  const { assets } = useView();
  return (
    <>
      {!document && <Photo asset={assets?.evidence[id]} small tone="print" tilt={1.4} className="board-reading-photo" />}
      <h3 className="woodtype text-head"><Words text={title} /></h3>
      <p><Tied text={text} /></p>
      {document && <p className="board-reading-document"><Tied text={document} /></p>}
      {points.map(point => point.text !== undefined && <p key={point.id}><b>{point.label}</b><Tied text={point.text} /></p>)}
    </>
  );
}
