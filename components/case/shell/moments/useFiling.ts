'use client';

import { useRef, useState, type AnimationEvent, type CSSProperties } from 'react';

import { feedback, useStage } from '@/components/kit';

import { SECTIONS } from '../sections';
import './useFiling.css';

/** 「卷宗」 on the navigation bar, wherever the layout puts it. */
const FILE_KEY = `.rail > :nth-child(${SECTIONS.findIndex(({ id }) => id === 'file') + 1})`;
/** The key gives way under the paper, and its brass catches the light. */
const SHINES = { filter: ['none', 'brightness(1.8)', 'none'] }, DIPS = { translate: ['0 0', '0 3px', '0 0'] };
const LANDING = { duration: 220, easing: 'ease-out' };

/**
 * Puts something away: it shrinks into 「卷宗」, or drops out of the screen while there is no navigation. `filing` goes on
 * an element as large as the screen that holds nothing but this one thing.
 */
export function useFiling(onFiled: () => void) {
  const { content, reducedMotion } = useStage();
  const page = useRef<HTMLDivElement>(null);
  const [flight, setFlight] = useState<{ key?: Element; style: CSSProperties }>();

  function putAway() {
    const root = page.current, thing = root?.firstElementChild;
    if (!root || !thing || flight) return;
    const stage = root.getBoundingClientRect(), from = thing.getBoundingClientRect();
    const key = content?.querySelector(FILE_KEY) ?? undefined;
    const to = key?.getBoundingClientRect() ?? new DOMRect(stage.left + stage.width / 2, stage.bottom + from.height);
    const x = from.left + from.width / 2, y = from.top + from.height / 2;
    feedback('page');
    const style = {
      transformOrigin: `${x - stage.left}px ${y - stage.top}px`,
      '--fly-x': `${to.left + to.width / 2 - x}px`,
      '--fly-y': `${to.top + to.height / 2 - y}px`,
    } as CSSProperties;
    setFlight({ key, style });
  }

  function land({ animationName }: AnimationEvent) {
    if (animationName !== 'filing') return;
    if (flight?.key) {
      feedback('close');
      flight.key.animate(reducedMotion ? SHINES : { ...SHINES, ...DIPS }, LANDING);
    }
    onFiled();
  }

  return { putAway, filing: { ref: page, style: flight?.style, 'data-filed': flight ? true : undefined, onAnimationEnd: land } };
}
