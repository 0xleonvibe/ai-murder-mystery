'use client';

import { useEffect, useState, type RefObject } from 'react';

import { bringIntoView, feedback, Icon, Paper } from '@/components/kit';
import { countOf } from '@/lib/numerals';

interface RingsBelowProps {
  /** How many details nobody has looked at yet. */
  count: number;
  /** The ring round the first of them. */
  ring: RefObject<HTMLElement | null>;
}

/** So much of a ring has to be in sight for somebody to notice it. */
const NOTICED = 0.75;

/** Sticks out at the foot of a document while something is ringed below the edge of what can be seen. */
export function RingsBelow({ count, ring }: RingsBelowProps) {
  const [isBelow, setBelow] = useState(false);
  useEffect(() => {
    if (!ring.current) return;
    const sight = new IntersectionObserver(entries => setBelow(entries.at(-1)!.intersectionRatio < NOTICED), { threshold: NOTICED });
    sight.observe(ring.current);
    return () => sight.disconnect();
  }, [ring]);

  const goThere = () => {
    feedback('tap');
    bringIntoView(ring.current, 'smooth', 'center');
    ring.current?.focus({ preventScroll: true });
  };
  return isBelow && (
    <button type="button" className="rings-below" onClick={goThere}>
      <Paper cut="chit" lift="high" className="rings-below-chit">
        纸上还有{countOf(count)}处
        <Icon name="next" className="rotate-90" />
      </Paper>
    </button>
  );
}
