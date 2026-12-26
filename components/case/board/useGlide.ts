'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

import { useStage } from '@/components/kit';

/** Together with the sheet that comes in below them (Panel.tsx). */
const GLIDE = { duration: 420, easing: 'cubic-bezier(.16, .84, .28, 1)' };

/** The question and its cards make room for what is needed next: they glide to their new places instead of jumping there. */
export function useGlide(desk: RefObject<HTMLElement | null>, phase: string): void {
  const { reducedMotion } = useStage();
  const seen = useRef<{ phase: string; places: Map<Element, number> }>(undefined);
  // After every render, so that it is known where they were before the one that changes the phase.
  useLayoutEffect(() => {
    const pieces = [...desk.current!.querySelectorAll('.question-paper, .slot')];
    const places = new Map(pieces.map(piece => [piece, piece.getBoundingClientRect().top]));
    const before = seen.current;
    seen.current = { phase, places };
    if (reducedMotion || !before || before.phase === phase) return;
    for (const [piece, top] of places) {
      const by = (before.places.get(piece) ?? top) - top;
      if (by) piece.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], GLIDE);
    }
  });
}
