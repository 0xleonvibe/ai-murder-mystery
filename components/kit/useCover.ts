import { useIsPresent } from 'motion/react';
import { useEffect, useEffectEvent, type RefObject } from 'react';

import { hush } from '@/lib/client/feed';

import { feedback } from './feedback';
import { useStage } from './Stage';
import { cover } from './stage/cover';

/**
 * For what lies on top of the screen, as a child of `overlay`. As long as it is there, everything underneath is out of
 * reach, the keyboard is with it (or with `focus`, a part of it) and Escape asks it to leave. Then the focus goes back
 * to where it was. The coming and the going are heard. A <Layer> does all this by itself.
 */
export function useCover(root: RefObject<HTMLElement | null>, onEscape: () => void, focus: RefObject<HTMLElement | null> = root): void {
  const { content } = useStage();
  const present = useIsPresent();
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !root.current?.inert) onEscape();
  });

  useEffect(() => {
    const top = root.current;
    if (!present || !top || !content) return;
    const before = document.activeElement;
    const uncover = cover([content, ...top.parentElement!.children].filter(other => other !== top));
    const speakUp = hush('news');
    focus.current?.focus({ preventScroll: true });
    window.addEventListener('keydown', escape);
    feedback('open');
    return () => {
      window.removeEventListener('keydown', escape);
      uncover();
      speakUp();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
      feedback('close');
    };
  }, [root, focus, present, content]);
}
