'use client';

import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

import { takeFocus } from '@/components/kit';

interface TurnProps {
  /** Another one: the screen is changed, not only what is on it. */
  id: string;
  children: ReactNode;
}

/** From one screen to the next like changing the paper: the old page slides off, the new one slides on, the pictures dissolve. */
export function Turn({ id, children }: TurnProps) {
  return <AnimatePresence><Page key={id}>{children}</Page></AnimatePresence>;
}

/** The papers of both screens move by themselves: a <Sheet> comes and goes with the screen it is on. */
function Page({ children }: { children: ReactNode }) {
  const here = useIsPresent();
  const page = useRef<HTMLDivElement>(null);

  // What was pressed to get here has gone with the old page.
  useEffect(() => takeFocus(page.current), []);

  return (
    <motion.div
      ref={page}
      tabIndex={-1}
      inert={!here}
      className="absolute inset-0 outline-none"
      style={{ zIndex: here ? 0 : 1 }}
      // Without `animate`, somebody who comes back in the very moment the page has gone finds it gone.
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24, ease: 'linear' }}
    >
      {children}
    </motion.div>
  );
}
