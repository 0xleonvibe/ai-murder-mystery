import { useEffect, type RefObject } from 'react';

import { bringBack, placeIn, type Place } from './place';

/** A finger has come to rest. */
const REST_MS = 120;

/**
 * Keeps in sight what is being read when a scroller gets another size. On a tablet that has been turned every line is
 * set anew, and as many pixels as before lead somewhere else. `arrange` gets the contents ready for the new size.
 */
export function useKeptPlace(scroller: RefObject<HTMLElement | null>, arrange?: (page: HTMLElement) => void): void {
  useEffect(() => {
    const page = scroller.current;
    if (!page) return;
    let place: Place | 'end' | undefined, timer = 0;
    let width = page.clientWidth, height = page.clientHeight;
    /** Where the page has been put from here. Until somebody scrolls on from there, the place is still the same. */
    let put: { left: number; top: number } | undefined;

    const onScroll = () => {
      // Half turned, and moved by the browser: the size below has not been seen to yet.
      if (page.clientWidth !== width || page.clientHeight !== height) return;
      if (put && page.scrollLeft === put.left && page.scrollTop === put.top) return;
      put = undefined;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = 0;
        place = placeIn(page);
      }, REST_MS);
    };
    const sizes = new ResizeObserver(() => {
      [width, height] = [page.clientWidth, page.clientHeight];
      arrange?.(page);
      if (timer || !place || (place !== 'end' && !place.item.isConnected)) return;
      bringBack(place, page);
      put = { left: page.scrollLeft, top: page.scrollTop };
    });
    sizes.observe(page);
    page.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      page.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, [scroller, arrange]);
}
