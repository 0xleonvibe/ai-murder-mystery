'use client';

import { useEffect, useState } from 'react';

import { useStage, useVoice } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import type { VoiceClip } from '@/types/case';

export type Pace = 'slow' | 'steady' | 'quick';

/** Time to read a sentence aloud under one's breath. */
const PER_LETTER_MS: Record<Pace, number> = { slow: 190, steady: 115, quick: 60 };
const PAUSE_MS: Record<Pace, number> = { slow: 2600, steady: 1700, quick: 900 };
const LEAD_IN_MS = 700;

export interface Replay {
  /** The entry that is being told. -1: about to begin. */
  at: number;
  /** The last one that has been told so far. */
  reached: number;
  state: 'playing' | 'paused' | 'over';
  pace: Pace;
  setPace: (pace: Pace) => void;
  /** Stops, goes on, or starts all over at the end. */
  toggle: () => void;
  pause: () => void;
  jump: (to: number) => void;
}

/** Tells one entry after the other, each for as long as it takes to read it, or to be read out. Somebody who avoids movement does it by hand. */
export function useReplay(entries: readonly { text: string; voice?: VoiceClip }[], running: boolean): Replay {
  const { reducedMotion } = useStage();
  const last = entries.length - 1;
  const [at, setAt] = useState(reducedMotion ? 0 : -1);
  const [reached, setReached] = useState(reducedMotion ? last : -1);
  const [paused, setPaused] = useState(reducedMotion);
  const [pace, setPace] = useState<Pace>('steady');

  const jump = (to: number) => {
    setAt(to);
    setReached(Math.max(reached, to));
  };
  const state = at >= last ? 'over' : paused ? 'paused' : 'playing';
  // Nobody can be read to as quickly as that.
  const voice = running && !paused && pace !== 'quick' ? entries[at]?.voice : undefined;
  const heard = useVoice(voice);
  const told = at < 0 ? 0 : Math.max(PER_LETTER_MS[pace] * entries[at].text.length, heard && voice ? voice.seconds * 1000 : 0);
  const rest = !running || state !== 'playing' ? undefined : at < 0 ? LEAD_IN_MS : PAUSE_MS[pace] + told;
  useEffect(() => {
    if (rest === undefined) return;
    const timer = setTimeout(() => {
      setAt(at + 1);
      setReached(now => Math.max(now, at + 1));
      audio.play('examine');
    }, rest);
    return () => clearTimeout(timer);
  }, [at, rest]);

  return {
    at,
    reached,
    state,
    pace,
    setPace,
    toggle: () => {
      if (state === 'over') {
        setAt(0);
        setReached(0);
        setPaused(false);
      } else setPaused(!paused);
    },
    pause: () => setPaused(true),
    jump,
  };
}
