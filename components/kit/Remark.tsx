'use client';

import { useEffect } from 'react';

import { Paper } from './Paper';
import { readingMs } from './readingMs';

export interface Note {
  text: string;
  /** The control it is about. */
  about: Element;
}

const GAP = 10;

/**
 * A word about one control, on a chit right next to it: why it cannot be used, or how. <Stage> shows it on top of
 * everything, one at a time, until the next touch.
 */
export function Remark({ note, onDone }: { note: Note; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, readingMs(note.text));
    window.addEventListener('pointerdown', onDone, { capture: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', onDone, { capture: true });
    };
  }, [note, onDone]);
  return <Paper ref={chit => { if (chit) place(chit, note.about); }} cut="chit" role="alert" className="remark">{note.text}</Paper>;
}

/** Above the control, or below it at the upper edge of the screen. */
function place(chit: HTMLElement, about: Element): void {
  const stage = chit.offsetParent?.getBoundingClientRect(), target = about.getBoundingClientRect();
  if (!stage) return;
  const centred = target.left - stage.left + (target.width - chit.offsetWidth) / 2, above = target.top - stage.top - chit.offsetHeight - GAP;
  chit.style.left = `${Math.max(GAP, Math.min(centred, stage.width - chit.offsetWidth - GAP))}px`;
  chit.style.top = `${above > GAP ? above : target.bottom - stage.top + GAP}px`;
}
