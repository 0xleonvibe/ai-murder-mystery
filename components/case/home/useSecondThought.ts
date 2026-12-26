'use client';

import { useState } from 'react';

import { DOUBLE_TAP_MS } from '@/lib/client/double-tap';

import type { Doubt } from './words';

/** Voices a doubt once. The answer is another tap, and not the second half of the first. */
export function useSecondThought(doubt: Doubt | undefined) {
  const [asked, setAsked] = useState<{ at: number; sure: boolean } | null>(null);

  /** Whether what was tapped may happen now. */
  const isSure = (): boolean => {
    if (!doubt || asked?.sure) return true;
    if (!asked) setAsked({ at: Date.now(), sure: false });
    else if (Date.now() - asked.at >= DOUBLE_TAP_MS) {
      setAsked({ ...asked, sure: true });
      return true;
    }
    return false;
  };
  return {
    /** What is on the page right now. */
    voiced: asked && !asked.sure ? doubt : undefined,
    isSure,
    forget: () => setAsked(null),
  };
}
