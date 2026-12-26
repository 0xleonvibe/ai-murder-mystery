'use client';

import { useEffect, useState } from 'react';

import { audio, themeMusic } from '@/lib/client/audio';
import { useNav, type Screen } from '@/lib/client/nav';
import type { AmbienceKey, CaseStage, CaseView, Id, MusicCue } from '@/types/case';

import { useAskedScore } from './useScore';

const STAGE_CUES: Record<Exclude<CaseStage, 'act1' | 'act2'>, MusicCue> = {
  briefing: 'title', prologue: 'title', interlude: 'tension', accusation: 'tension', showdown: 'showdown', epilogue: 'truth',
};
const SCREEN_CUES: Record<Screen, MusicCue> = {
  map: 'explore', scene: 'explore', file: 'explore', help: 'explore', talk: 'interview', person: 'interview', board: 'deduce',
};

/** Music and ambience of the whole room follow from where the player is. A screen that wants another piece has `useScore`. */
export function useSoundtrack(view: CaseView): void {
  const { screen, params } = useNav();
  const { stage, scenes, suspects } = view;
  const searching = stage === 'act1' || stage === 'act2';
  const { cue = searching ? SCREEN_CUES[screen] : STAGE_CUES[stage] } = useAskedScore();

  // Reading a file or looking at the map, one still stands where one has been last.
  const spot: Id | undefined = screen === 'scene' ? params.id : screen === 'person' ? suspects.find(person => person.id === params.id)?.homeSceneId : undefined;
  const [last, setLast] = useState(spot);
  if (spot && spot !== last) setLast(spot);
  const ambience: AmbienceKey | null = (searching && scenes.find(scene => scene.id === (spot ?? last))?.ambience) || null;

  const { theme } = view.case;
  useEffect(() => { audio.music(themeMusic(theme), cue); }, [theme, cue]);
  useEffect(() => { audio.ambience(ambience); }, [ambience]);
  // The home page asks for its own music, but knows nothing of a storm that is still blowing.
  useEffect(() => () => audio.ambience(null), []);
}
