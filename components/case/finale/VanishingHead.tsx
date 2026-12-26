'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import './VanishingHead.css';

/**
 * The head of a page that gets fuller and fuller. As soon as not everything fits any more it goes, and altogether: half
 * of it would look like a mistake. It is back when there is room for all of it again.
 */
export function VanishingHead({ children }: { children: ReactNode }) {
  const head = useRef<HTMLDivElement>(null);
  const [isAway, setAway] = useState(false);
  useEffect(() => {
    const own = head.current!, page = own.closest('.sheet-body');
    if (!page) return;
    // Whether the page is too low for everything on it and the head, no matter whether that is there now.
    const measure = () => {
      if (own.getAnimations().length) return; // on its way, and measured again when it has arrived
      const { style } = own;
      style.transition = 'none';
      style.gridTemplateRows = '1fr';
      const isCrowded = page.scrollHeight > page.clientHeight + 1;
      style.gridTemplateRows = '';
      void own.offsetHeight; // back to what is seen, so that the change starts from there
      style.transition = '';
      setAway(isCrowded);
    };
    const sizes = new ResizeObserver(measure);
    for (const part of [page, ...page.children]) sizes.observe(part);
    own.addEventListener('transitionend', measure);
    return () => {
      sizes.disconnect();
      own.removeEventListener('transitionend', measure);
    };
  }, []);
  return <div ref={head} className="vanishing-head" data-away={isAway || undefined}>{children}</div>;
}
