'use client';

import { useId, useLayoutEffect, useRef } from 'react';

import { Paper, ScrollFade, TextButton, Tied } from '@/components/kit';
import type { CardView, Id } from '@/types/case';

import type { Point } from './box';
import { lay } from './lay';
import './Note.css';
import { scrollerIn, type Sight, type Viewport } from './room';
import { useBeside } from './useBeside';
import { useBorrowedFocus } from './useBorrowedFocus';
import { useOwnLayer } from './useOwnLayer';

interface NoteProps {
  text: string;
  /** What the place is called. */
  label?: string;
  sight: Sight;
  layer: string;
  /** What was taken from here earlier. */
  evidence: CardView[];
  viewport: Viewport;
  onLook: (evidenceId: Id) => void;
  onPutAway: () => void;
  /** Its layer has been closed. */
  onGone: () => void;
}

/** What was noticed at a place where there is nothing to take: a chit lying next to it, which moves with the picture. */
export function Note({ text, label, sight, layer, evidence, viewport, onLook, onPutAway, onGone }: NoteProps) {
  const { camera } = viewport;
  const chit = useRef<HTMLDivElement>(null);
  /** Where the picture is scrolled to when the chit lies where it was laid. */
  const home = useRef<Point>({ x: 0, y: 0 });
  const words = useId();
  useBorrowedFocus(chit);
  useOwnLayer(layer, onGone);

  useBeside(sight, viewport, surroundings => {
    home.current = surroundings.scroll;
    lay(chit.current!, surroundings);
    follow(chit.current!, camera.current!, home.current);
  });
  useLayoutEffect(() => {
    const scroller = scrollerIn(camera.current!), onScroll = () => follow(chit.current!, camera.current!, home.current);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [camera]);

  return (
    <div ref={chit} role="dialog" aria-label={label ?? '现在还不行'} aria-describedby={words} tabIndex={-1} className="search-note" onClick={onPutAway}>
      <Paper cut="chit" lift="high" className="search-note-paper">
        <ScrollFade>
          {label && <p className="printed">{label}</p>}
          <p id={words} className="text-body font-semibold"><Tied text={text} /></p>
        </ScrollFade>
        {evidence.map(({ id, title }) => (
          <span key={id} onClick={event => event.stopPropagation()}><TextButton label={`细看${title}`} onPress={() => onLook(id)} /></span>
        ))}
      </Paper>
    </div>
  );
}

function follow(chit: HTMLElement, camera: HTMLElement, home: Point): void {
  const { scrollLeft, scrollTop } = scrollerIn(camera);
  chit.style.translate = `${home.x - scrollLeft}px ${home.y - scrollTop}px`;
}
