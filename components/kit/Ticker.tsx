'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { Paper } from './Paper';
import { readingMs } from './readingMs';
import { useStage } from './Stage';
import { TextButton } from './TextButton';
import './Ticker.css';

interface Action {
  label: string;
  onPress: () => void;
}

interface TickerProps {
  /** null = nothing to say. A new `id` replaces the strip that is showing. */
  news: { id: string; text: string } | null;
  /** What can be done about it. The strip stays until then; without it fingers go right through. */
  action?: Action;
  /** It has been there long enough. Not called while there is something to be done about it. */
  onDone: () => void;
}

/** One line about the others, on a strip of paper pushed into the plate. In the way of nothing that can be pressed. */
export function Ticker({ news, action, onDone }: TickerProps) {
  // Beside the overlay, not in it, like <Toast>: it has to be in reach while something lies on the screen.
  const stage = useStage().overlay?.parentElement;
  const { id, text = '' } = news ?? {};
  const stays = action !== undefined;
  const leave = useEffectEvent(onDone);
  useEffect(() => {
    if (id === undefined || stays) return;
    const timer = setTimeout(() => leave(), readingMs(text));
    return () => clearTimeout(timer);
  }, [id, text, stays]);
  return stage && createPortal(
    <div role="status" className="ticker">
      <AnimatePresence mode="wait">{news && <Strip key={news.id} text={news.text} action={action} />}</AnimatePresence>
    </div>,
    stage,
  );
}

const OUT = 'translateX(var(--out))';

function Strip({ text, action }: { text: string; action?: Action }) {
  // Found once: it leaves where it has come from, whatever the screen under it has become.
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const has = (selector: string) => slot.current!.closest('.stage')?.querySelector(selector);
    slot.current!.dataset.place = has('.cinema') ? 'cinema' : has('.plate-progress') ? 'plate' : has('.plate-key') ? 'key' : 'corner';
  }, []);
  return (
    <div ref={slot} className="ticker-slot">
      <motion.div
        className="ticker-strip"
        initial={{ transform: OUT }}
        animate={{ transform: 'translateX(0%)' }}
        exit={{ transform: OUT, transition: { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } }}
        transition={{ duration: 0.42, ease: [0.16, 0.84, 0.28, 1] }}
      >
        <Paper cut="chit" lift="flat" className="ticker-paper">
          <span>{text}</span>
          {action && <TextButton label={action.label} onPress={action.onPress} />}
        </Paper>
      </motion.div>
    </div>
  );
}
