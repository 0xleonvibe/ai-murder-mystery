'use client';

import { useEffect, type RefObject } from 'react';

import { takeFocus } from '@/components/kit';
import { usePlaying } from '@/lib/client/moments';

/** The keyboard goes on at this new part of the screen. Nothing behind a curtain can take it, so that is tried again when the curtain has gone. */
export function useFocusOnArrival(part: RefObject<HTMLElement | null>): void {
  const playing = usePlaying();
  useEffect(() => takeFocus(part.current), [part, playing]);
}
