'use client';

import { CinemaFrame } from '@/components/kit';
import { useHold } from '@/lib/client/moments';
import type { CaseView } from '@/types/case';

import { useView } from '../useView';
import { useBeats } from './useBeats';

interface ReplayProps {
  stage: CaseView['pastCutscenes'][number]['stage'];
  onDone: () => void;
}

/** A cutscene that is over, once more and for this player alone. */
export function Replay({ stage, onDone }: ReplayProps) {
  const scene = useView().pastCutscenes.find(past => past.stage === stage);
  const beats = useBeats(scene);
  useHold(scene !== undefined);
  return scene && <CinemaFrame title={scene.title} beats={beats} onDone={onDone} />;
}
