'use client';

import { useEffect } from 'react';
import { create } from 'zustand';

import type { MusicCue } from '@/types/case';

/** What the screen has asked for. undefined: the music of the stage. */
export const useAskedScore = create<{ cue?: MusicCue | null }>()(() => ({}));

/** Another piece than the stage has, for as long as this screen wants it. null is silence. */
export function useScore(cue: MusicCue | null): void {
  useEffect(() => {
    useAskedScore.setState({ cue });
    return () => useAskedScore.setState({ cue: undefined });
  }, [cue]);
}
