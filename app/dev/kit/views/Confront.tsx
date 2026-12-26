import { useRef, useState, type RefObject } from 'react';

import { CardFace, CardSlot, CardTray, Cord, InkButton, Paper, Pin, useStage } from '@/components/kit';
import type { CardView, ImageAsset } from '@/types/case';

import { CARDS } from '../samples';
import { Furniture, Picture, type ViewProps } from './parts';

interface PlaceProps {
  card?: CardView;
  asset?: ImageAsset;
  question: RefObject<HTMLElement | null>;
  linked: boolean;
}

/** One card of the proof with its cord to the question, or the empty place for it. */
function Place({ card, asset, question, linked }: PlaceProps) {
  const pin = useRef<HTMLElement>(null);
  if (!card) return <CardSlot label="空位" />;
  return (
    <div className="relative">
      <CardFace card={card} asset={asset} size="tray" />
      <Pin ref={pin} className="top-4 left-1/2" />
      <Cord from={question} to={pin} taut={linked} />
    </div>
  );
}

/** A question with two places for its proof, the cards below. */
export function Confront({ art, sample }: ViewProps) {
  const { layout } = useStage();
  const question = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string[]>(['ev_01']);
  const [linked, setLinked] = useState(false);
  const pick = (next: string[]) => { setSelected(next); setLinked(false); };
  const chosen = [0, 1].map(i => CARDS.find(card => card.id === selected[i]));
  return (
    <>
      <Picture asset={art.scenes?.sc_3} />
      <div className="absolute inset-0 bg-night/55" />
      <div className="absolute inset-x-0 top-[66px] bottom-[calc(var(--rail-b)+312px)] flex flex-col items-center justify-evenly wide:left-(--rail-l) short:top-2 short:right-[calc(46%+16px)] short:bottom-[204px] short:left-(--rail-l) [@media(max-height:700px)]:[--card-h:116px]">
        <Paper cut="chit" className="max-w-[420px] px-6 py-3 text-center text-body font-bold text-balance">
          {layout !== 'short' && <Pin ref={question} className="top-full left-1/2" />}
          {sample.kept}
        </Paper>
        {layout !== 'short' && (
          <div className="flex gap-10 tall:gap-5">
            {chosen.map((card, i) => <Place key={card?.id ?? i} card={card} asset={card && art.evidence?.[card.id]} question={question} linked={linked} />)}
          </div>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-(--rail-b) z-4 wide:left-(--rail-l) short:left-(--rail-l) compact:tall:[--card-h:clamp(124px,19dvh,172px)]">
        <InkButton label={linked ? '连上了' : '连起来'} disabledReason={selected.length < 2 ? '还差一张卡片' : undefined} onPress={() => setLinked(true)} className="mx-auto mb-1 !w-60 short:absolute short:right-5 short:bottom-[min(204px,100dvh-110px)]" />
        <CardTray cards={CARDS} assets={art.evidence} selected={selected} onSelect={pick} max={2} filters used={['ev_05', 'st_01', 'st_03', 'fa_02']} fresh={['ev_04']} />
      </div>
      <Furniture at="deduce" status="断线，正在重连" />
    </>
  );
}
