'use client';

import { useRef, useState, type RefObject } from 'react';

import { feedback } from '@/components/kit';
import type { CardView } from '@/types/case';

/** At least so many pixels of text for every one of the finger. */
const PACE = 1.6;
const KEY_STEP_PX = 90;

/** The card that is being read, for as long as a finger rests on it. What does not fit can be pushed up with that finger. */
export function useReading(desk: RefObject<HTMLElement | null>) {
  const [card, setCard] = useState<CardView>();
  const isOpen = useRef(false);

  const show = (next: CardView | undefined) => {
    isOpen.current = next !== undefined;
    setCard(next);
    if (next) feedback('page');
  };
  const page = () => desk.current?.querySelector('.question-reading .scroll-fade');

  return {
    card, isOpen, show,
    /** The finger came down at `start` and has got to `now`. Three fifths of its way up lead to the end of the text. */
    push(start: number, now: number) {
      const text = page();
      if (text) text.scrollTop = (start - now) * Math.max(PACE, (text.scrollHeight - text.clientHeight) / (start * 0.6));
    },
    /** With the keyboard: `by` is 1 or -1. */
    step(by: number) {
      const text = page();
      if (text) text.scrollTop += by * KEY_STEP_PX;
    },
  };
}
