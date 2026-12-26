'use client';

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { hush } from '@/lib/client/feed';

import { useStage } from '../Stage';
import { cover } from './cover';

/**
 * Something played on top of the screen and of any open panel, which are out of reach until it is over. The keyboard
 * goes to the button marked `data-next`, and back to where it was afterwards.
 */
export function Curtain({ children }: { children: ReactNode }) {
  const { overlay, content } = useStage();
  const root = useRef<HTMLDivElement>(null);

  // Together with the first and the last frame: a quick second tap must not get through to the screen.
  useLayoutEffect(() => {
    if (!overlay || !content) return;
    const before = document.activeElement;
    const others = [content, ...overlay.children].filter(other => other !== root.current);
    const uncover = cover(others);
    const speakUp = hush('all');
    const takeKeyboard = () => root.current?.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true });
    // Right after loading there is no keyboard to move yet, and a focus ring would come out of nowhere.
    if (navigator.userActivation?.hasBeenActive !== false) takeKeyboard();
    // A panel that closes underneath hands it back to whoever had it before.
    const onFocus = ({ target }: FocusEvent) => { if (others.some(other => other.contains(target as Node))) takeKeyboard(); };
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('focusin', onFocus);
      uncover();
      speakUp();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [overlay, content]);

  // Safari does not focus a button that is tapped, it only takes the focus away from the one that has it.
  const keepFocus = (event: MouseEvent<HTMLElement>) => {
    if (!(event.target as HTMLElement).closest('input, textarea')) event.preventDefault();
  };
  return overlay && createPortal(<div ref={root} className="absolute inset-0" onMouseDown={keepFocus}>{children}</div>, overlay);
}
