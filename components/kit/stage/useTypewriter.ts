'use client';

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import type { Settings } from '@/lib/client/settings';

import { tiedLetters } from '../tailOf';

/** Characters per second. */
const PACE: Record<Settings['textSpeed'], number> = { slow: 13, normal: 24, fast: 46, instant: Infinity };
const FAST_FORWARD = 260;

const FULL_STOP = /[。！？…!?]/;
const SHORT_STOP = /[，、；：—,;:]/;
const CLOSING = /[。！？…，、；：—!?,;:”’」』）》]/;

/** How long the voice rests after a character, in characters. A run of marks counts once, at its end. */
function restAfter(letters: string[], index: number): number {
  const next = letters[index + 1];
  if (next === undefined || CLOSING.test(next)) return 0;
  const mark = CLOSING.test(letters[index]) ? letters.slice(Math.max(0, index - 2), index + 1).join('') : '';
  return FULL_STOP.test(mark) ? 8 : SHORT_STOP.test(mark) ? 3 : 0;
}

interface TypewriterOptions {
  speed: Settings['textSpeed'];
  fast: boolean;
  /** After every step, with the number of characters written so far. */
  onType: (count: number) => void;
}

/** Writes a text one character at a time. The text may grow while it is being written. */
export function useTypewriter(text: string, { speed, fast, onType }: TypewriterOptions) {
  const letters = useMemo(() => tiedLetters(text), [text]);
  const pace = speed === 'instant' ? Infinity : fast ? FAST_FORWARD : PACE[speed];
  const written = useRef(0);
  const [count, setCount] = useState(0);
  const report = useEffectEvent(onType);

  useEffect(() => {
    if (pace === Infinity) return;
    let before = performance.now(), credit = 0;
    let frame = requestAnimationFrame(function tick(now) {
      // A tab that comes back from the background goes on where it was.
      credit += (Math.min(now - before, 100) / 1000) * pace;
      before = now;
      const start = written.current;
      while (written.current < letters.length && credit >= 1) {
        credit -= 1 + restAfter(letters, written.current);
        written.current += 1;
      }
      if (written.current !== start) {
        setCount(written.current);
        report(written.current);
      }
      if (written.current < letters.length) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [letters, pace]);

  const finish = useCallback(() => {
    written.current = letters.length;
    setCount(letters.length);
  }, [letters]);

  const at = pace === Infinity ? letters.length : Math.min(count, letters.length);
  return { letters, at, complete: at === letters.length, finish };
}
