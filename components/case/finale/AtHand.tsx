'use client';

import { motion } from 'motion/react';
import { useRef, type ReactNode } from 'react';

import { useStage } from '@/components/kit';
import { cn } from '@/lib/utils';

import './arriving.css';
import './AtHand.css';
import { useFocusOnArrival } from './useFocusOnArrival';

const LEAVE = { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } as const;

/**
 * What lies on the desk within reach: below the page in `tall`, at the lower left of it otherwise. Comes in from the
 * near edge and leaves the same way, inside an <AnimatePresence>.
 */
export function AtHand({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  const { layout } = useStage();
  const panel = useRef<HTMLDivElement>(null);
  useFocusOnArrival(panel);
  const tall = layout === 'tall';
  const away = { transform: tall ? 'translate(0%, 38%)' : 'translate(-14%, 10%)', opacity: 0 };
  return (
    <motion.div
      ref={panel}
      role="group"
      tabIndex={-1}
      aria-label={label}
      className={cn('at-hand arriving', className)}
      initial={away}
      animate={{ transform: 'translate(0%, 0%)', opacity: 1 }}
      exit={{ ...away, transition: LEAVE }}
      transition={{ duration: 0.42, ease: [0.16, 0.84, 0.28, 1] }}
    >
      {children}
    </motion.div>
  );
}
