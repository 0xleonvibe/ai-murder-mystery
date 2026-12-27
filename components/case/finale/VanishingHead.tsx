'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import './VanishingHead.css';

/**
 * The head of a page that gets fuller and fuller. As soon as not everything fits any more it goes, and altogether: half
 * of it would look like a mistake. It is back when there is room for all of it again.
 */
export function VanishingHead({ children }: { children: ReactNode }) {
  const head = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const own = head.current!, page = own.closest('.sheet-body');
    if (!page) return;
    // Whether the page is too low for everything on it and all of the head, no matter how much of that is there now.
    const measure = () => {
      const { style } = own, seen = own.offsetHeight;
      style.transitionProperty = 'opacity';
      style.gridTemplateRows = '1fr';
      const whole = own.offsetHeight, isCrowded = page.scrollHeight > page.clientHeight + 1;
      style.gridTemplateRows = `${whole && seen / whole}fr`;
      void own.offsetHeight; // back to what is seen, so that the change starts from there
      style.transitionProperty = style.gridTemplateRows = '';
      // Not a frame later: what has just got room again must not begin to go.
      own.toggleAttribute('data-away', isCrowded);
    };
    const sizes = new ResizeObserver(measure);
    for (const part of [page, ...page.children]) sizes.observe(part);
    return () => sizes.disconnect();
  }, []);
  return <div ref={head} className="vanishing-head">{children}</div>;
}
