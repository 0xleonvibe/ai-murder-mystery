'use client';

import { useEffect, useState } from 'react';

import { feedback, Paper, Photo, ScrollFade, Sheet, Stub, Stubs, Tied, useStage, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import type { CardView } from '@/types/case';

import { useView } from '../../useView';
import { Cover } from './Cover';
import './Finds.css';
import { Seal } from './Seal';
import { useFiling } from './useFiling';

interface FindsProps {
  cards: CardView[];
  onDone: () => void;
}

/** New evidence and new conclusions, one after the other: to be looked at, then put away into the file. */
export function Finds({ cards, onDone }: FindsProps) {
  const [at, setAt] = useState(0);
  const card = cards[at];
  return <Find key={card.id} card={card} onDone={() => (at + 1 < cards.length ? setAt(at + 1) : onDone())} />;
}

function Find({ card, onDone }: { card: CardView; onDone: () => void }) {
  const { putAway, filing } = useFiling(onDone);
  const proven = card.kind === 'fact';
  useEffect(() => feedback(proven ? 'solve' : 'evidence', 'success'), [proven]);
  return (
    <Cover label="收进卷宗" onNext={putAway}>
      <div {...filing} className="find">
        {proven ? <Conclusion card={card} onFile={putAway} /> : <Tag card={card} onFile={putAway} onOpen={onDone} />}
      </div>
    </Cover>
  );
}

interface TagProps {
  card: CardView;
  onFile: () => void;
  /** The file is about to open at this piece. */
  onOpen: () => void;
}

function Tag({ card, onFile, onOpen }: TagProps) {
  const { assets, suspects } = useView();
  const { layout } = useStage();
  const { screen, params, go } = useNav();
  // During a conversation it is the other one who hands it over.
  const giver = screen === 'person' ? suspects.find(person => person.id === params.id) : undefined;
  const open = () => {
    onOpen();
    go('file', { tab: 'evidence', id: card.id });
  };
  const photo = <Photo asset={assets?.evidence[card.id]} tone="print" tilt={-1.2} className="find-photo" />;
  const name = <h2 className="woodtype text-hero text-balance wide:text-center"><Words text={card.title} /></h2>;
  const text = <p className="text-body font-semibold"><Tied text={card.brief} /></p>;
  return (
    <Sheet
      label={`新证物：${card.title}`}
      stock="kraft"
      column
      className="find-tag"
      footer={<Stubs><Stub label="细看" onPress={open} /><Stub label="收进卷宗" tone="zhu" onPress={onFile} /></Stubs>}
    >
      {layout === 'wide' ? <>{name}{photo}{text}</> : <div className="find-body">{photo}{name}{text}</div>}
      {giver && <p className="mt-3 border-t border-ink/40 pt-2 text-small font-bold text-ink-soft"><b className="mr-3 text-print-type">来自</b>{giver.name}</p>}
    </Sheet>
  );
}

function Conclusion({ card, onFile }: { card: CardView; onFile: () => void }) {
  return (
    <Paper cut="slip" lift="high" className="conclusion">
      <ScrollFade className="conclusion-words">
        <p className="printed">结论成立</p>
        <h2 className="woodtype text-hero text-balance"><Words text={card.title} /></h2>
        <p className="text-body font-semibold"><Tied text={card.brief} /></p>
      </ScrollFade>
      <Seal kind="concluded" after={420} className="conclusion-stamp" />
      <Stubs className="conclusion-foot"><Stub label="收进卷宗" tone="zhu" onPress={onFile} /></Stubs>
    </Paper>
  );
}
