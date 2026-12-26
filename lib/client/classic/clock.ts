'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { serverNow } from '../api.ts';
import { advanceByClock, useRoom } from './store.ts';

function everySecond(notify: () => void): () => void {
  const timer = setInterval(notify, 1000);
  return () => clearInterval(timer);
}

/** The server is asked again while it finds that the time is not up yet. */
const ASK_AGAIN_MS = 3000;

/** Whole seconds until this phase ends by itself. null: it goes on until the host ends it. */
export function useSecondsLeft(): number | null {
  const { autoAdvance, phaseDeadline } = useRoom().room;
  const deadline = autoAdvance ? phaseDeadline : undefined;
  return useSyncExternalStore(everySecond, () => (deadline === undefined ? null : Math.max(0, Math.ceil((deadline - serverNow()) / 1000))), () => null);
}

/** Every player's page tells the server when the time is up, so that nobody has to stay for the others. */
export function useAdvanceByClock(): void {
  const phase = useRoom().room.currentPhase;
  const isOver = useSecondsLeft() === 0;
  useEffect(() => {
    if (!isOver) return;
    const ask = () => void advanceByClock(phase);
    ask();
    const timer = setInterval(ask, ASK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [isOver, phase]);
}

export const inMinutes = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
