'use client';

import { useEffect } from 'react';

import { audio, themeMusic } from '@/lib/client/audio';
import { useRoom } from '@/lib/client/classic/store';
import type { MusicCue } from '@/types/case';
import type { GamePhase } from '@/types/game';

const CUES: Record<GamePhase, MusicCue> = {
  LOBBY: 'title', READING: 'explore', INTRO: 'interview', DISCUSSION_1: 'interview', INVESTIGATION_1: 'explore',
  DISCUSSION_2: 'interview', INVESTIGATION_2: 'explore', FINAL_DISCUSSION: 'tension', VOTING: 'tension', REVEAL: 'truth',
};

/** Follows the phases, and nothing a single player does: everybody at the table hears the same. */
export function useSoundtrack(): void {
  const { room: { currentPhase }, scenario: { theme = 'tutorial' } } = useRoom();
  const cue = CUES[currentPhase];
  useEffect(() => { audio.music(themeMusic(theme), cue); }, [theme, cue]);
}
