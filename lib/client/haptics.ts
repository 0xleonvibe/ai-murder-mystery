'use client';

import { useSyncExternalStore } from 'react';

import { getSettings } from './settings.ts';

export type HapticKind = 'tap' | 'success' | 'warning' | 'heavy';

/** Milliseconds on, off, on… */
const PATTERNS: Record<HapticKind, number[]> = {
  tap: [10],
  success: [14, 70, 24],
  warning: [30, 60, 30],
  heavy: [80, 40, 120],
};

/** Safari has no vibration at all, and desktop browsers accept the call with nothing to shake. */
export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && 'vibrate' in navigator && window.matchMedia('(pointer: coarse)').matches;
}

/** The same for rendering: false on the server and until hydration is over. */
export function useHapticsSupported(): boolean {
  return useSyncExternalStore(() => () => undefined, hapticsSupported, () => false);
}

export function haptic(kind: HapticKind): void {
  // Before the first tap browsers refuse, with an error on the console.
  if (getSettings().haptics && hapticsSupported() && navigator.userActivation.hasBeenActive) navigator.vibrate(PATTERNS[kind]);
}
