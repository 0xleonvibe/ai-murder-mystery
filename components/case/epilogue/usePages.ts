'use client';

import { useNav } from '@/lib/client/nav';

import type { ChapterId } from './scenery';

/**
 * The pages of the file as steps in the history of the room, each on top of the one it was turned from: the back key turns
 * back, and after a reload the same page is open. `pages`: those there are, the first one below all others.
 */
export function usePages(pages: readonly ChapterId[], first: ChapterId): [current: ChapterId, turnTo: (page: ChapterId) => void] {
  const { layers, openLayer, closeLayer } = useNav();
  const trail = [first, ...layers.filter((layer): layer is ChapterId => pages.some(page => page === layer))];
  const turnTo = (page: ChapterId) => {
    const at = trail.indexOf(page);
    if (at < 0) openLayer(page);
    else if (at + 1 < trail.length) closeLayer(trail[at + 1]);
  };
  return [trail[trail.length - 1], turnTo];
}
