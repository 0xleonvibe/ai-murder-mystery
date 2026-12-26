'use client';

import { useEffect, useEffectEvent, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { CardFace, useStage } from '@/components/kit';
import type { CardView } from '@/types/case';

import './Noted.css';
import { Seal } from './Seal';
import { useFiling } from './useFiling';

interface NotedProps {
  cards: CardView[];
  /** The screen has put its seal on them already, while they were spoken. */
  stamped?: boolean;
  onDone: () => void;
}

const SHOWN_MS = 1500;
const SEEN_BEFORE_MS = 320;

/** What was said, on its way from the transcript into the file. It passes by itself and keeps nobody from going on. */
export function Noted({ cards, stamped, onDone }: NotedProps) {
  const { overlay } = useStage();
  const { putAway, filing } = useFiling(onDone);
  const leave = useEffectEvent(putAway);
  useEffect(() => {
    const timer = setTimeout(() => leave(), stamped ? SEEN_BEFORE_MS : SHOWN_MS);
    return () => clearTimeout(timer);
  }, [stamped]);
  return overlay && createPortal(
    <div {...filing} className="noted" role="status">
      <div className="noted-strips">
        {cards.map((card, i) => <div key={card.id} style={{ '--n': i } as CSSProperties}><CardFace card={card} size="tray" /></div>)}
        {!stamped && <Seal kind="recorded" corner after={300} />}
      </div>
    </div>,
    overlay,
  );
}
