'use client';

import { motion } from 'motion/react';
import { useRef, type KeyboardEvent, type RefObject } from 'react';

import { Paper, ScrollFade, Speech, type SpeechHandle } from '@/components/kit';
import type { DialogueLine } from '@/types/case';

import './Introduction.css';
import { useBorrowedFocus } from './useBorrowedFocus';

interface IntroductionProps {
  lines: DialogueLine[];
  speech: RefObject<SpeechHandle | null>;
  onDone: () => void;
}

/** What it looks like here, told on a strip of paper below the picture. */
export function Introduction({ lines, speech, onDone }: IntroductionProps) {
  const strip = useRef<HTMLDivElement>(null);
  useBorrowedFocus(strip);
  // Whoever came in with the keyboard goes on with the same key.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!event.repeat) speech.current?.next();
  };
  return (
    <motion.div
      ref={strip}
      tabIndex={-1}
      className="introduction"
      onKeyDown={onKeyDown}
      initial={{ transform: 'translateY(70%) rotate(-1.6deg)', opacity: 0 }}
      animate={{ transform: 'translateY(0%) rotate(0deg)', opacity: 1 }}
      exit={{ transform: 'translateY(60%) rotate(1.2deg)', opacity: 0, transition: { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } }}
      transition={{ duration: 0.5, ease: [0.16, 0.84, 0.28, 1] }}
    >
      <Paper lift="high" className="introduction-paper">
        <ScrollFade className="introduction-page"><Speech ref={speech} plain lines={lines} onDone={onDone} /></ScrollFade>
      </Paper>
    </motion.div>
  );
}
