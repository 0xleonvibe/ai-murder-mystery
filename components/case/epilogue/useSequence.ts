'use client';

import { useEffect, useState } from 'react';

import { useStage } from '@/components/kit';

/**
 * A short timeline. Returns how many of its steps have happened; `rests[n]` is the pause in ms before step n + 1. With
 * reduced motion all of them have happened from the start.
 */
export function useSequence(rests: readonly number[], running: boolean): { at: number; finish: () => void } {
  const { reducedMotion } = useStage();
  const [count, setCount] = useState(0);
  const at = reducedMotion ? rests.length : count;
  const rest = running ? rests[at] : undefined;
  useEffect(() => {
    if (rest === undefined) return;
    const timer = setTimeout(() => setCount(at + 1), rest);
    return () => clearTimeout(timer);
  }, [at, rest]);
  return { at, finish: () => setCount(rests.length) };
}
