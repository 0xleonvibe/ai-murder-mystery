'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useEffectEvent } from 'react';
import { createPortal } from 'react-dom';

import { Paper } from './Paper';
import { readingMs } from './readingMs';
import { useStage } from './Stage';

interface ToastProps {
  /** null = nothing to say. A new `id` replaces the note that is showing. */
  notice: { id: string; text: string } | null;
  /** The note has been on screen long enough, or was tapped away. */
  onDone: () => void;
}

const AWAY = { transform: 'translate(-112%, -30%) rotate(-9deg)', opacity: 0 };

/** A slip of paper from the upper left: why something did not work, or what this player has to know. For the others see <Ticker>. */
export function Toast({ notice, onDone }: ToastProps) {
  // Beside the overlay, not in it: a layer makes everything there and below inert, and nobody would hear of the notice.
  const stage = useStage().overlay?.parentElement;
  const { id, text = '' } = notice ?? {};
  const leave = useEffectEvent(onDone);
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => leave(), readingMs(text));
    return () => clearTimeout(timer);
  }, [id, text]);
  return stage && createPortal(
    <div role="status" className="toast">
      <AnimatePresence mode="popLayout">
        {notice && (
          <motion.div
            key={notice.id}
            onClick={onDone}
            initial={AWAY}
            animate={{ transform: 'translate(0%, 0%) rotate(-1.2deg)', opacity: 1 }}
            exit={{ ...AWAY, transition: { duration: 0.22, ease: [0.6, 0, 0.9, 0.5] } }}
            transition={{ duration: 0.5, ease: [0.16, 0.84, 0.28, 1] }}
          >
            <Paper cut="chit" className="toast-note">{notice.text}</Paper>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    stage,
  );
}
