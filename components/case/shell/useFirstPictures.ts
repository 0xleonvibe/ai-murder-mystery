'use client';

import { preload } from 'react-dom';

import type { Place } from '@/lib/client/nav';
import { usePreload } from '@/lib/client/preload';
import type { CaseView } from '@/types/case';

import { facesOnMap, firstPictures } from './firstPictures';

const NOTHING: string[] = [];

/** Fetches what a screen opens with. true once it can be shown, or is given up. `view` is null until that is known. */
export function useFirstPictures(view: CaseView | null, place: Pick<Place, 'screen' | 'params'>): boolean {
  // Only sent for, not held: they are small, and would push out the large ones.
  for (const src of view ? facesOnMap(view, place) : NOTHING) preload(src, { as: 'image', fetchPriority: 'low' });
  return usePreload(view ? firstPictures(view, place) : NOTHING);
}
