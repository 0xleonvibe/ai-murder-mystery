'use client';

import { useEffect, useRef } from 'react';

import { Art, BrassButton, feedback, Lamp, Stamp, useStage, type StampKind } from '@/components/kit';
import { audio } from '@/lib/client/audio';
import { isSolved } from '@/lib/client/view';
import { cn } from '@/lib/utils';

import '../finale/arriving.css';
import { GoOn } from '../finale/GoOn';
import { useFocusOnArrival } from '../finale/useFocusOnArrival';
import { useView } from '../useView';
import { CaseBook } from './CaseBook';
import './Closing.css';
import { keepPart } from './progress';
import { useSequence } from './useSequence';

interface ClosingProps {
  /** false: the curtain is still in front of it. */
  running: boolean;
  onOpen: () => void;
}

/** What happens, and after how many ms. */
const SOLVED = { shut: 700, landed: 560, sealed: 320, ranked: 520, done: 700 };
const COLD = { shut: 700, landed: 560, dark: 420, sealed: 1100, done: 800 };

/**
 * The file is closed for good. Solved: 结案 and the rank are stamped on it, and the lamp burns on. Otherwise the lamp
 * goes out first, and what is stamped in the dark is 悬案.
 */
export function Closing({ running, onOpen }: ClosingProps) {
  const { roomId, assets, epilogue } = useView();
  const { reducedMotion } = useStage();
  const rank = epilogue?.truth?.score.rank;
  const solved = isSolved(epilogue);
  const steps = solved ? SOLVED : COLD;
  const { at, finish } = useSequence(Object.values(steps), running);
  const has = (step: string) => { const index = Object.keys(steps).indexOf(step); return index >= 0 && index < at; };

  const landed = has('landed'), dark = has('dark'), sealed = has('sealed'), done = has('done');
  useEffect(() => { if (landed) feedback('close', 'heavy'); }, [landed]);
  useEffect(() => { if (dark) audio.play('fail'); }, [dark]);
  useEffect(() => { if (done && solved) audio.play('win'); }, [done, solved]);
  useEffect(() => { if (epilogue) keepPart(roomId, epilogue, done ? 'file' : 'closing'); }, [roomId, epilogue, done]);

  const seals: StampKind[] = solved ? ['closed', ...(rank ? [`rank-${rank}` as const] : [])] : ['cold'];
  const pressed = solved ? Number(sealed) + Number(has('ranked')) : Number(sealed);

  return (
    <div className="closing" data-dark={dark || undefined} data-done={done || undefined}>
      {assets && <Art asset={assets.keyart} blur />}
      <i className="closing-night" />
      <div className="closing-table">
        <Lamp scenic level={solved ? 3 : dark ? 0 : 1} size="100%" className="closing-lamp" />
        <CaseBook shut={has('shut')} banded={landed}>
          {seals.slice(0, pressed).map((kind, i) => <Stamp key={kind} kind={kind} animate={!reducedMotion} className={cn(i > 0 && 'rotate-7')} />)}
        </CaseBook>
      </div>
      {/* Not before the cover is down: whoever has tapped through the confession is still tapping. */}
      {landed && !done && <GoOn label="跳过" onPress={finish} />}
      {done && <OpenKey onPress={onOpen} />}
    </div>
  );
}

function OpenKey({ onPress }: { onPress: () => void }) {
  const button = useRef<HTMLButtonElement | null>(null);
  useFocusOnArrival(button);
  return (
    <div ref={key => { button.current = key?.querySelector('button') ?? null; }} className="closing-key">
      <BrassButton label="翻开案卷" className="arriving" onPress={onPress} />
    </div>
  );
}
