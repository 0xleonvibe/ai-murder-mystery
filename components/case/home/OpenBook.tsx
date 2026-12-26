'use client';

import { motion, useIsPresent } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';

import { Paper, ScrollFade, useStage, Volume } from '@/components/kit';
import { DOUBLE_TAP_MS } from '@/lib/client/double-tap';
import type { ImageAsset, ThemeKey } from '@/types/case';

import './book.css';

/**
 * The cover turns over in two quarters: its front up to the edge, then its lining from there down onto the desk. The way
 * back is in book.css: the words go first, then the cover falls shut, while the volume goes back to where it came from.
 */
const QUARTER = 0.26;
const LIFTING = { duration: QUARTER, ease: [0.5, 0, 0.9, 0.7] } as const, FALLING = { duration: 0.32, delay: QUARTER, ease: [0.2, 0.5, 0.3, 1] } as const;
const OPENING = { duration: 0.56, ease: [0.3, 0.6, 0.25, 1] } as const, CLOSING = { duration: 0.4, delay: 0.1, ease: [0.5, 0, 0.3, 1] } as const;

const LIFTED = 0, TYPESET = 1, TURNING = 2, TURNED = 3;

/**
 * The closed volume comes forward, its pages are set behind the cover, the cover turns. Each step waits until the one
 * before is on the screen: setting the pages takes a slow phone half a second, and nobody should see them empty.
 */
function useOpening() {
  const [step, setStep] = useState(LIFTED);
  const [tapIsOver, setTapIsOver] = useState(false);
  useEffect(() => {
    if (step >= TURNING) return;
    const frame = requestAnimationFrame(() => setStep(step + 1));
    return () => cancelAnimationFrame(frame);
  }, [step]);
  useEffect(() => {
    const timer = setTimeout(() => setTapIsOver(true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, []);
  const turned = step === TURNED;
  return { typeset: step >= TYPESET, turning: step >= TURNING, turned, open: turned && tapIsOver, onTurned: () => setStep(TURNED) };
}

interface OpenBookProps {
  theme: ThemeKey;
  title: string;
  /** The painting on its cover. */
  art?: ImageAsset;
  /** What the first page says. */
  text: ReactNode;
  /** Lies between the text and the form: on the right page where that is tall enough. */
  pictures?: ReactNode;
  /** What is to be filled in: `.application`, a scroller, and below it `.application-actions`, always in view. */
  form: ReactNode;
}

/**
 * A volume that lies open on the desk, its first page on the left and the inside of its cover on the right. An upright
 * screen shows the page alone, with everything on it.
 */
export function OpenBook({ theme, title, art, text, pictures, form }: OpenBookProps) {
  const { layout } = useStage();
  const { typeset, turning, turned, open, onTurned } = useOpening();
  const closing = !useIsPresent();

  const front = <Volume theme={theme} title={title} art={art} turn="facing" standIn />;
  // The volume itself, and its front as long as that is not turned over.
  const binding = (
    <div aria-hidden className="contents">
      <div className="book-binding"><Volume theme={theme} title="" turn="facing" /></div>
      {!turned && (
        <motion.div
          className="book-front"
          initial={{ transform: 'rotateY(0deg)' }}
          animate={turning && { transform: 'rotateY(90deg)' }}
          transition={LIFTING}
          onAnimationComplete={onTurned}
        >
          {front}
        </motion.div>
      )}
      {turned && closing && <div className="book-front">{front}</div>}
    </div>
  );

  return (
    <div className="book-lift" data-opening={!open || undefined} data-closing={closing || undefined}>
      {layout === 'tall' ? (
        <motion.div
          className="book"
          initial={{ transform: 'scale(1.06)' }}
          animate={{ transform: 'scale(1)' }}
          exit={{ transform: 'scale(1.06)', transition: CLOSING }}
          transition={OPENING}
        >
          <Paper lift="flat" className="book-page">
            {typeset && <ScrollFade className="book-text"><div className="book-content">{text}{pictures}</div></ScrollFade>}
            {typeset && form}
          </Paper>
          {binding}
        </motion.div>
      ) : (
        <motion.div
          className="book"
          initial={{ transform: 'translate(25%, 0%) scale(1.12)' }}
          animate={{ transform: 'translate(0%, 0%) scale(1)' }}
          exit={{ transform: 'translate(25%, 0%) scale(1.12)', transition: CLOSING }}
          transition={OPENING}
        >
          <div className="book-half">
            <Paper lift="flat" className="book-page">
              {typeset && <ScrollFade className="book-text"><div className="book-content">{text}{layout === 'short' && pictures}</div></ScrollFade>}
            </Paper>
            {binding}
          </div>
          <motion.div
            className="book-half book-lining"
            initial={{ transform: 'rotateY(-90deg)' }}
            animate={turning && { transform: 'rotateY(0deg)' }}
            transition={FALLING}
          >
            <Paper lift="flat" className="book-page">
              {typeset && layout === 'wide' && pictures && <ScrollFade className="book-text">{pictures}</ScrollFade>}
              {typeset && form}
            </Paper>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
