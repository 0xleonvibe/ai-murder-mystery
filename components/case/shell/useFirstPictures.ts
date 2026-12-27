'use client';

import { useEffect } from 'react';
import { preload as sendFor } from 'react-dom';

import type { Place } from '@/lib/client/nav';
import { preload, release, usePreload } from '@/lib/client/preload';
import type { CaseView } from '@/types/case';

import { boardPicture, facesOnMap, firstPictures } from './firstPictures';

const NOTHING: string[] = [];

/** Fetches what a screen opens with. true once it can be shown, or is given up. `view` is null until that is known. */
export function useFirstPictures(view: CaseView | null, place: Pick<Place, 'screen' | 'params'>): boolean {
  // Only sent for, not held: they are small, and would push out the large ones.
  for (const src of view ? facesOnMap(view, place) : NOTHING) sendFor(src, { as: 'image', fetchPriority: 'low' });
  const ready = usePreload(view ? firstPictures(view, place) : NOTHING);

  // Behind them in the queue, and nobody waits for it: when the board is opened it is in the browser's cache.
  const board = view && boardPicture(view);
  useEffect(() => { if (board) void preload([board]).then(() => release([board])); }, [board]);
  return ready;
}
