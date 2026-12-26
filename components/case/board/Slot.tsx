'use client';

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

import { CardFace, CardSlot, Cord, feedback, Pin, useStage } from '@/components/kit';
import type { CardView, Id, ImageAsset } from '@/types/case';

import './Slot.css';

interface SlotProps {
  card?: CardView;
  asset?: ImageAsset;
  /** Where the card was before: it comes from there. */
  from?: DOMRect;
  /** The other end of its cord. */
  knot: RefObject<HTMLElement | null>;
  taut: boolean;
  /** A card is being held over it. */
  over: boolean;
  /** Missing once the card is there to stay. */
  onTakeBack?: (id: Id) => void;
}

/** 卡位: a place for one card, which is tied to the question as soon as it is there. */
export function Slot({ card, asset, from, knot, taut, over, onTakeBack }: SlotProps) {
  const { remark } = useStage();
  const pin = useRef<HTMLElement>(null);
  return (
    <li className="slot" data-card={card?.id} data-kind={card?.kind} data-over={over || undefined}>
      {!card && (
        <button type="button" className="slot-empty" onClick={event => { feedback('tap'); remark('点一张卡，它就放到这里', event.currentTarget); }}>
          <CardSlot label="空位" />
        </button>
      )}
      {card && (
        <>
          <Arrival key={card.id} from={from}>
            <CardFace card={card} asset={asset} size="tray" onPress={onTakeBack && (() => onTakeBack(card.id))} />
            <Pin ref={pin} className="slot-pin" />
          </Arrival>
          <Cord from={pin} to={knot} taut={taut} />
        </>
      )}
    </li>
  );
}

/** Comes over from where it was. In the tray it may have been wider and lower, so it starts from the middle and as large on the whole. */
function Arrival({ from, children }: { from?: DOMRect; children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  const { reducedMotion } = useStage();
  useLayoutEffect(() => {
    if (!from || !card.current || reducedMotion) return;
    const to = card.current.getBoundingClientRect();
    const x = middle(from.left, from.width) - middle(to.left, to.width), y = middle(from.top, from.height) - middle(to.top, to.height);
    const scale = Math.sqrt((from.width * from.height) / (to.width * to.height));
    card.current.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.16, .84, .28, 1)' });
  }, [from, reducedMotion]);
  return <div ref={card} className="slot-card">{children}</div>;
}

const middle = (start: number, length: number) => start + length / 2;
