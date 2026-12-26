'use client';

import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import type { Id } from '@/types/case';

/** Whoever comes in looks around first. Then everything in view glints once, and after that one thing now and then. */
const FIRST_MS = 1500, NEXT_MS = 560, PAUSE_MS = 6000;

/**
 * Suspicious places catch the light.
 * @param inView the ids that may glint. Asked for every time: the picture moves.
 * @param active false while something else has the player's attention
 * @returns how often each of them has glinted, and a way to make one do it now
 */
export function useGlints(inView: () => readonly Id[], active: boolean): [Readonly<Record<Id, number>>, (id: Id) => void] {
  const [glints, setGlints] = useState<Readonly<Record<Id, number>>>({});
  const turn = useRef(0);
  const ask = useEffectEvent(inView);
  const glint = useCallback((id: Id) => setGlints(now => ({ ...now, [id]: (now[id] ?? 0) + 1 })), []);

  // A plain effect would be cleared too late: whoever is asked measures the picture, and that is gone by then.
  useLayoutEffect(() => {
    if (!active) return;
    let timer = setTimeout(function next() {
      const spots = ask();
      if (spots.length) glint(spots[turn.current % spots.length]);
      turn.current += 1;
      timer = setTimeout(next, turn.current < spots.length ? NEXT_MS : PAUSE_MS);
    }, FIRST_MS);
    return () => clearTimeout(timer);
  }, [active, glint]);

  return [glints, glint];
}
