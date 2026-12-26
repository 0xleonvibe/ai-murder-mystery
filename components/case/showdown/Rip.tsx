'use client';

import type { AnimationEvent, ReactNode } from 'react';

import { feedback } from '@/components/kit';

import './Rip.css';

interface RipProps {
  /** What is torn, once more: printed on both pieces. */
  children: ReactNode;
  /** From now on it is in two pieces. */
  onTear: () => void;
  /** The pieces have dropped off the page. */
  onDone: () => void;
}

const SCRAPS = [1, 2, 3, 4, 5, 6];

/**
 * Tears what lies in a box across its middle, right where it is. The edges are the ones of <Tear>, as wide as the box:
 * the statement of a suspect and the excuse of the culprit are torn by the same hand.
 */
export function Rip({ children, onTear, onDone }: RipProps) {
  const onAnimationStart = ({ animationName }: AnimationEvent) => {
    if (animationName !== 'rip-up') return;
    feedback('break', 'heavy');
    onTear();
  };
  const onAnimationEnd = ({ animationName }: AnimationEvent) => { if (animationName === 'rip-over') onDone(); };
  return (
    <div aria-hidden className="rip" onAnimationStart={onAnimationStart} onAnimationEnd={onAnimationEnd}>
      {(['down', 'up'] as const).map(part => (
        <div key={part} className="rip-piece" data-part={part}>
          <i className="rip-cast" />
          <div className="rip-skin">{children}</div>
          <i className="rip-core" />
        </div>
      ))}
      {SCRAPS.map(n => <i key={n} className="rip-scrap" data-n={n} style={{ backgroundImage: `url(/ui/scrap-${n}.webp)` }} />)}
      <i className="rip-flash" />
      <i className="rip-over" />
    </div>
  );
}
