'use client';

import { feedback, Scale } from '@/components/kit';
import { inMinutes, useSecondsLeft } from '@/lib/client/classic/clock';
import { useRoom } from '@/lib/client/classic/store';
import { phaseName } from '@/lib/phases';

/** Little time left: said in red. */
const HURRY_S = 60;

/** On the plate: where the game stands and how long this phase still lasts. Opens the agenda. */
export function PhaseKey({ onPress }: { onPress: () => void }) {
  const { currentPhase, phaseSequence } = useRoom().room;
  const seconds = useSecondsLeft();
  const at = phaseSequence.indexOf(currentPhase) / (phaseSequence.length - 1);
  return (
    <button type="button" className="classic-phase-key" onClick={() => { feedback('tap'); onPress(); }}>
      <b>{phaseName(currentPhase, phaseSequence)}</b>
      {seconds === null
        ? <Scale at={at} className="mr-1.5" />
        : <span className="classic-phase-clock" data-hurry={seconds <= HURRY_S || undefined}>{inMinutes(seconds)}</span>}
      <span className="sr-only">，看这一局的流程和在座的人</span>
    </button>
  );
}
