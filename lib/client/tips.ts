'use client';

// Which reminders of the assistant have been shown on this device. A game brings each of them once, but whoever has
// learned something in one case does not want to be taught it in the next.

import { create } from 'zustand';

import type { TipKey } from '@/types/case';

import { readStored, writeStored } from './storage.ts';

const STORAGE_KEY = 'mm:tips';

const useTold = create<{ keys: readonly unknown[] }>()(() => ({ keys: [] }));

export const wasTold = (key: TipKey): boolean => useTold.getState().keys.includes(key);

export function noteTold(key: TipKey): void {
  if (!wasTold(key)) keep([...useTold.getState().keys, key]);
}

/** From the next game on everything is told once more. */
export const forgetTold = (): void => keep([]);

/** There is something to be told once more. */
export const useAnyTold = (): boolean => useTold(({ keys }) => keys.length > 0);

function keep(keys: readonly unknown[]): void {
  useTold.setState({ keys });
  writeStored(STORAGE_KEY, keys);
}

/** The server and the first client render know of none; what is stored follows right after hydration. */
if (typeof window !== 'undefined') {
  const stored = readStored(STORAGE_KEY);
  if (Array.isArray(stored)) useTold.setState({ keys: stored });
}
