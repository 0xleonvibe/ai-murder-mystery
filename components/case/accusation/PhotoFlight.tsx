'use client';

import { motion } from 'motion/react';
import { useState } from 'react';

import { feedback } from '@/components/kit';

interface PhotoFlightProps {
  /** The photograph that has been taken, where it was lying. */
  print: HTMLElement;
  /** Where it is going to be stuck, in px of the screen. */
  to: DOMRect;
  onLanded: () => void;
}

/** A photograph on its way from the desk to the form. A copy of the one that was tapped: another would be blank until its picture is decoded. */
export function PhotoFlight({ print, to, onLanded }: PhotoFlightProps) {
  const [{ copy, from }] = useState(() => ({ copy: withoutName(print), from: print.getBoundingClientRect() }));
  const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}) rotate(0deg)`;
  const above = `translate(${(from.left - to.left) * 0.16}px, ${(from.top - to.top) * 0.16 - 18}px) scale(1.22) rotate(-7deg)`;
  return (
    <motion.div
      ref={hand => hand?.replaceChildren(copy)}
      aria-hidden
      className="pointer-events-none absolute z-20 origin-top-left"
      style={{ left: to.left, top: to.top, width: to.width }}
      initial={{ transform: start }}
      animate={{ transform: [start, above, 'translate(0px, 0px) scale(1) rotate(-2deg)'] }}
      transition={{ duration: 0.46, times: [0, 0.62, 1], ease: [[0.16, 0.84, 0.28, 1], [0.62, 0.02, 0.94, 0.48]] }}
      onAnimationComplete={() => { feedback('present', 'success'); onLanded(); }}
    />
  );
}

function withoutName(print: HTMLElement): HTMLElement {
  const copy = print.cloneNode(true) as HTMLElement;
  copy.querySelector('.portrait-name')?.remove();
  copy.style.rotate = '';
  return copy;
}
