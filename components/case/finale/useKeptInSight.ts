'use client';

import { useEffect, useEffectEvent } from 'react';

import { bringIntoView, useStage } from '@/components/kit';

/**
 * Scrolls to an element as soon as `isWanted`, and again whenever the page it is on gets lower or higher, or something on
 * that page. `last`: nothing comes after it, so the page goes to its very end, where nothing fades out and where the reading
 * has stopped. There it stays by itself when something above gets lower.
 */
export function useKeptInSight(isWanted: boolean, find: () => HTMLElement, last = false): void {
  const { reducedMotion } = useStage();
  const findNow = useEffectEvent(find);
  const show = useEffectEvent((element: HTMLElement, page: Element) => {
    if (last) page.scrollTo({ top: page.scrollHeight, behavior: reducedMotion ? 'instant' : 'smooth' });
    else bringIntoView(element, 'smooth');
  });
  useEffect(() => {
    if (!isWanted) return;
    const element = findNow(), page = element.closest('.sheet-body');
    if (!page) return;
    const sizes = new ResizeObserver(() => show(element, page));
    for (const part of last ? [page] : [page, ...page.children]) sizes.observe(part);
    return () => sizes.disconnect();
  }, [isWanted, last]);
}
