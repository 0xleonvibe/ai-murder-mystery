'use client';

import type { RefObject } from 'react';

import { Paper } from '@/components/kit';
import type { DialogueLine } from '@/types/case';

import { Rip } from './Rip';
import './TornRebuttal.css';

interface TornRebuttalProps {
  lines: DialogueLine[];
  /** Where the strips lie. */
  over: RefObject<HTMLElement | null>;
  onDone: () => void;
}

/** Lies exactly over the strips on the report, and is torn in their place: the pieces may leave the page, they cannot. */
export function TornRebuttal({ lines, over, onDone }: TornRebuttalProps) {
  // What it covered is seen from its beginning.
  const uncover = () => over.current?.closest('.sheet-body')?.scrollTo({ top: 0 });
  return (
    <div ref={box => { if (box && over.current) place(box, over.current); }} className="torn-rebuttal">
      <Rip onTear={uncover} onDone={onDone}>
        <ol className="rebuttal">{lines.map(({ text }, i) => <li key={i}><Paper cut="strip" className="strip-paper">{text}</Paper></li>)}</ol>
      </Rip>
    </div>
  );
}

/** Only what can be seen of them: a long rebuttal is scrolled. */
function place(box: HTMLElement, body: HTMLElement): void {
  const pile = body.querySelector<HTMLElement>('.rebuttal'), page = body.closest('.sheet-body'), stage = box.offsetParent;
  if (!pile || !page || !stage) return;
  const origin = stage.getBoundingClientRect(), whole = pile.getBoundingClientRect(), seen = page.getBoundingClientRect();
  const top = Math.max(whole.top, seen.top), bottom = Math.min(whole.bottom, seen.bottom);
  Object.assign(box.style, { left: `${whole.left - origin.left}px`, top: `${top - origin.top}px`, width: `${whole.width}px`, height: `${bottom - top}px` });
  box.style.setProperty('--scrolled', `${whole.top - top}px`);
  box.style.setProperty('--first', `${(pile.firstElementChild as HTMLElement).offsetHeight}px`);
}
