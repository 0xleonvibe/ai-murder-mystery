'use client';

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

import { Curtain } from '@/components/kit';

import './Cover.css';

interface CoverProps {
  /** What going on does, for screen readers. */
  label?: string;
  onNext: () => void;
  /** How long it takes to get here. A tap in this time was meant for whatever was there before. */
  arrivesMs?: number;
  children: ReactNode;
}

/** They know for themselves what a tap does. On a sheet there is a choice between its stubs. */
const OWN_TAPS = 'button, .sheet';

/**
 * Lies over the screen while something is shown to the player. A tap goes on wherever it lands, and so does the
 * keyboard, which starts out here.
 */
export function Cover({ label = '继续', onNext, arrivesMs = 450, children }: CoverProps) {
  const since = useRef(Infinity);
  useEffect(() => { since.current = performance.now(); }, []);
  const wait = (event: MouseEvent) => {
    if (performance.now() - since.current < arrivesMs) event.stopPropagation();
  };
  const goOn = (event: MouseEvent) => {
    if (!(event.target as Element).closest(OWN_TAPS)) onNext();
  };
  return (
    <Curtain>
      <div className="contents" onClickCapture={wait} onClick={goOn}>
        <button type="button" data-next aria-label={label} className="cover-next" onClick={onNext} />
        {children}
      </div>
    </Curtain>
  );
}
