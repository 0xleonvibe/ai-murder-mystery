'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Closer to the end than this, the player is following the conversation. */
const NEAR_PX = 60;

/**
 * Keeps a scroller at its end while lines are added, unless the player has scrolled back to read. `content` goes on the
 * only child of the scroller. `missed`: something has been added out of sight since then.
 */
export function useStickToEnd(): { content: RefObject<HTMLDivElement | null>; missed: boolean; toEnd: () => void } {
  const content = useRef<HTMLDivElement>(null);
  const [missed, setMissed] = useState(false);

  useEffect(() => {
    const list = content.current, scroller = list?.parentElement;
    if (!list || !scroller) return;
    let following = true;
    let height = 0;
    let top = 0;
    const stick = () => {
      if (following) {
        scroller.scrollTop = scroller.scrollHeight;
        top = scroller.scrollTop; // further up than before when a line has shrunk, and that is not the player going back
      } else if (list.offsetHeight > height + 4) setMissed(true);
      height = list.offsetHeight;
    };
    const onScroll = () => {
      const before = top;
      top = scroller.scrollTop;
      // The event comes a frame later than the scrolling, and the text may have grown since. Only a player goes back up.
      if (scroller.scrollHeight - scroller.clientHeight - top < NEAR_PX) following = true;
      else if (top < before) following = false;
      if (following) setMissed(false);
    };
    const sizes = new ResizeObserver(stick);
    sizes.observe(list);
    sizes.observe(scroller);
    // Within one frame a line can shrink and the next one come. The browser scrolls back for the first before it tells of
    // sizes, and that would look like the player going back.
    const lines = new MutationObserver(stick);
    lines.observe(list, { childList: true, subtree: true });
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      lines.disconnect();
      scroller.removeEventListener('scroll', onScroll);
    };
  }, []);

  const toEnd = useCallback(() => {
    const scroller = content.current?.parentElement;
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  }, []);
  return { content, missed, toEnd };
}
