'use client';

import { useEffect } from 'react';

import { Lamp, Paper, ScrollFade, TextButton, Tied } from '@/components/kit';

interface FindingProps {
  label: string;
  /** Missing while it is still being looked up. */
  text?: string;
  /** Read for the first time: putting it away writes it on the tag. */
  fresh: boolean;
  onDone: () => void;
}

/** What there is to see at a detail, jotted down on a chit. */
export function Finding({ label, text, fresh, onDone }: FindingProps) {
  // Its button goes with it. The keyboard carries on at the ring that was pressed.
  useEffect(() => {
    const ring = document.activeElement;
    return () => { if (document.activeElement === document.body && ring instanceof HTMLElement) ring.focus({ preventScroll: true }); };
  }, []);
  return (
    <Paper cut="chit" lift="high" className="finding">
      <i aria-hidden className="finding-stroke" />
      <h3 className="finding-label printed">{label}</h3>
      {text === undefined ? <Lamp busy size={44} label="正在细看" className="place-self-center" /> : (
        <>
          <ScrollFade className="finding-text text-body font-semibold"><p role="status"><Tied text={text} /></p></ScrollFade>
          <TextButton label={fresh ? '记下' : '看过了'} onPress={onDone} className="justify-self-end" />
        </>
      )}
    </Paper>
  );
}
