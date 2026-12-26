'use client';

import { useState } from 'react';

import { usePlaying } from '@/lib/client/moments';

/**
 * The value as it was before whatever is being played now: what hangs on the wall must not give away what the player is
 * about to be shown. `revealed` lets the new value through while it is still being shown.
 */
export function useSettled<T>(value: T, revealed = false): T {
  const playing = usePlaying();
  const [settled, setSettled] = useState(value);
  const open = !playing || revealed;
  if (open && settled !== value) setSettled(value);
  return open ? value : settled;
}
