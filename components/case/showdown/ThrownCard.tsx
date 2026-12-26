'use client';

import { motion, type Variants } from 'motion/react';

import { CardFace, feedback } from '@/components/kit';
import type { ImageAsset } from '@/types/case';

import type { Throw } from './duel';

interface ThrownCardProps {
  thrown: Throw;
  asset?: ImageAsset;
  onLanded: () => void;
  /** It is off the page again. */
  onGone: () => void;
}

const HIT = 'translate(0px, 0px) rotate(-5deg) scale(1)';
const FALL = [0.5, 0, 0.8, 0.6] as const;

/** The card that has been drawn: slapped on the rebuttal, and either it holds or it is knocked off. */
export function ThrownCard({ thrown: { card, from, to, fate }, asset, onLanded, onGone }: ThrownCardProps) {
  const left = to.left + (to.width - from.width) / 2, top = to.top + (to.height - from.height) / 2;
  const x = from.left - left, y = from.top - top;
  const start = `translate(${x}px, ${y}px) rotate(0deg) scale(1)`;
  const routes: Variants = {
    flying: {
      transform: [start, `translate(${x * 0.3}px, ${y * 0.3 - 46}px) rotate(9deg) scale(1.3)`, HIT],
      transition: { duration: 0.34, times: [0, 0.62, 1], ease: [[0.16, 0.84, 0.28, 1], [0.62, 0.02, 0.94, 0.48]] },
    },
    lying: { transform: HIT },
    holding: {
      transform: [HIT, 'translate(-4px, 6px) rotate(-7deg) scale(1.03)', 'translate(26px, 300px) rotate(22deg) scale(.94)'],
      opacity: [1, 1, 0],
      transition: { duration: 1.1, times: [0, 0.52, 1], ease: ['linear', FALL] },
    },
    knocked: {
      transform: [HIT, 'translate(-22px, -44px) rotate(-24deg) scale(1.1)', 'translate(-150px, 330px) rotate(-118deg) scale(.9)'],
      opacity: [1, 1, 0],
      transition: { duration: 0.62, times: [0, 0.2, 1], ease: [[0.1, 0.7, 0.3, 1], FALL] },
    },
    back: { transform: [HIT, start], transition: { duration: 0.32, ease: [0.16, 0.84, 0.28, 1] } },
  };
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute z-6"
      style={{ left, top, width: from.width }}
      variants={routes}
      initial={{ transform: start }}
      animate={fate}
      onAnimationComplete={now => {
        if (now === 'flying') {
          feedback('present', 'heavy');
          onLanded();
        } else if (now === 'knocked' || now === 'back') onGone();
      }}
    >
      <CardFace card={card} asset={asset} size="tray" />
    </motion.div>
  );
}
