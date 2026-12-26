'use client';

import { motion, useIsPresent } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

import { takeFocus, useStage } from '@/components/kit';

interface PanelProps {
  /** In its place from the start. */
  isOut?: boolean;
  /** Out of the way for now. Stays as it is. */
  hidden?: boolean;
  children: ReactNode;
}

/** What is needed next. It comes in from the edge of the screen, and what was there before goes out the same way. */
export function Panel({ isOut = false, hidden = false, children }: PanelProps) {
  const away = { [useStage().layout === 'short' ? 'x' : 'y']: '108%' };
  const isPresent = useIsPresent();
  const inUse = isPresent && !hidden;
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!inUse) return;
    // Not at once: a new screen takes the focus for itself.
    const frame = requestAnimationFrame(() => takeFocus(panel.current));
    return () => cancelAnimationFrame(frame);
  }, [inUse]);

  return (
    <motion.div
      ref={panel}
      tabIndex={-1}
      inert={!inUse}
      data-leaving={!isPresent || undefined}
      className="question-panel-piece outline-none!"
      initial={isOut ? false : away}
      animate={hidden ? away : { x: 0, y: 0 }}
      exit={away}
      transition={inUse ? { duration: 0.42, ease: [0.16, 0.84, 0.28, 1] } : { duration: 0.22, ease: 'easeIn' }}
    >
      {children}
    </motion.div>
  );
}
