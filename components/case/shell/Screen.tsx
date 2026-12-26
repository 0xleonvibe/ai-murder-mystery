'use client';

import { useEffect, type ComponentType } from 'react';

import { Boundary } from '@/components/shared/Boundary';
import { SpoiltPage } from '@/components/shared/SpoiltPage';
import { loadFont } from '@/lib/client/fonts';
import { useNav } from '@/lib/client/nav';
import { useWakeLock } from '@/lib/client/use-wake-lock';
import type { CaseStage } from '@/types/case';

import { Accusation } from '../accusation';
import { Cutscene } from '../cutscene';
import { Epilogue } from '../epilogue';
import { Lobby } from '../lobby';
import { Showdown } from '../showdown';
import { useView } from '../useView';
import { Investigation } from './Investigation';
import { useSoundtrack } from './useSoundtrack';
import { wordsOf } from './viewWords';

const STAGES: Record<CaseStage, ComponentType> = {
  briefing: Lobby,
  prologue: Cutscene,
  act1: Investigation,
  interlude: Cutscene,
  act2: Investigation,
  accusation: Accusation,
  showdown: Showdown,
  epilogue: Epilogue,
};
/** Long stretches of reading, without a touch. */
const READ_THROUGH: readonly CaseStage[] = ['prologue', 'interlude', 'showdown', 'epilogue'];

/** The screen that belongs to where the case stands, and what goes with it: sound, typeface and a display that stays on. */
export function Screen() {
  const view = useView();
  const { stage } = view;
  // Somebody has to be listening in every stage: a new one starts at the map, with all layers closed.
  const { screen } = useNav();
  useSoundtrack(view);
  useWakeLock(READ_THROUGH.includes(stage) || screen === 'person');
  useEffect(() => void loadFont(wordsOf(view)), [view]);

  const Current = STAGES[stage];
  return <Boundary key={stage} fallback={retry => <SpoiltPage alone onRetry={retry} />}><Current /></Boundary>;
}
