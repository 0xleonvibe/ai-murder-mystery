'use client';

import { useDeferredValue, useEffect, useMemo, useRef, type RefObject } from 'react';

import { usePlaying } from '@/lib/client/moments';

/**
 * A question goes away together with the list it was chosen from, and the focus with it. For somebody who plays with the
 * keyboard it is put on what comes next: the first control in a part of the screen, or the last one. `step` changes with
 * everything that takes the place of something else.
 */
export function useKeyboardPath(partRef: RefObject<HTMLElement | null>, end: 'first' | 'last', step: string): void {
  const byKeys = useRef(false);
  useEffect(() => {
    // Whoever has come here with the keyboard goes on with it. The page as a whole gets the focus in any case.
    byKeys.current = document.activeElement?.matches('button:focus-visible') ?? false;
    const note = ({ type }: Event) => { byKeys.current = type === 'keydown'; };
    window.addEventListener('keydown', note, true);
    window.addEventListener('pointerdown', note, true);
    return () => {
      window.removeEventListener('keydown', note, true);
      window.removeEventListener('pointerdown', note, true);
    };
  }, []);

  // Deferred like the cards of a tray, which are dealt only after it has come.
  const next = useDeferredValue(useMemo(() => ({ partRef, end, step }), [partRef, end, step]));
  const reached = useRef<typeof next>(undefined);
  // Nothing can be reached under what is played on top of the screen. It is tried again when that is over.
  const playing = usePlaying();
  useEffect(() => {
    const part = next.partRef.current;
    if (reached.current === next || !byKeys.current || !part || part.closest('[inert]')) return;
    reached.current = next;
    const controls = part.querySelectorAll<HTMLElement>('button, input');
    const target = part instanceof HTMLInputElement ? part : controls[next.end === 'first' ? 0 : controls.length - 1];
    // On a touch screen the focus would bring up a keyboard that covers what has just been said.
    if (target instanceof HTMLInputElement && matchMedia('(pointer: coarse)').matches) return;
    target?.focus({ preventScroll: true });
  }, [next, playing]);
}
