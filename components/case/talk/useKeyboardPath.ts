'use client';

import { useDeferredValue, useEffect, useMemo, useRef, type RefObject } from 'react';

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
  useEffect(() => {
    const part = next.partRef.current;
    if (!byKeys.current || !part || part.closest('[inert]')) return;
    const controls = part.querySelectorAll<HTMLElement>('button, input');
    const target = part instanceof HTMLInputElement ? part : controls[next.end === 'first' ? 0 : controls.length - 1];
    // On a touch screen the focus would bring up a keyboard that covers what has just been said.
    if (target instanceof HTMLInputElement && matchMedia('(pointer: coarse)').matches) return;
    target?.focus({ preventScroll: true });
  }, [next]);
}
