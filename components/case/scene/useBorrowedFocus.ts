'use client';

import { useIsPresent } from 'motion/react';
import { useLayoutEffect, type RefObject } from 'react';

/** Something that opens takes the focus, so that keys and screen readers are where the eyes are. Closing gives it back. */
export function useBorrowedFocus(taker: RefObject<HTMLElement | null>): void {
  // On its way out it has been closed already.
  const open = useIsPresent();
  useLayoutEffect(() => {
    if (!open) return;
    const element = taker.current!, before = document.activeElement;
    element.focus({ preventScroll: true });
    return () => {
      // The player may have gone on to something else by then.
      if (before instanceof HTMLElement && element.contains(document.activeElement)) before.focus({ preventScroll: true });
    };
  }, [taker, open]);
}
