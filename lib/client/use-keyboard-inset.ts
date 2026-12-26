'use client';

import { create } from 'zustand';

import { isTextField } from './device.ts';

const useInset = create<number>(() => 0);

/** Height of the on-screen keyboard over the page in CSS pixels, 0 when there is none. Also on the root as `--kb`. */
export function useKeyboardInset(): number {
  return useInset();
}

/** Started once by <DeviceRoot>. The keyboard shrinks the visual viewport only, the page keeps its size. */
export function trackKeyboard(): () => void {
  const measure = () => {
    const viewport = window.visualViewport;
    // Without a focused field there is no keyboard, whatever the viewport says: iOS 26.0 keeps the small height.
    const inset = viewport && isTextField(document.activeElement)
      ? Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
      : 0;
    if (inset === useInset.getState()) return;
    document.documentElement.style.setProperty('--kb', `${inset}px`);
    useInset.setState(inset);
  };
  const tracking = new AbortController();
  const { signal } = tracking;
  window.visualViewport?.addEventListener('resize', measure, { signal });
  window.visualViewport?.addEventListener('scroll', measure, { signal });
  document.addEventListener('focusin', measure, { signal });
  document.addEventListener('focusout', measure, { signal });
  return () => tracking.abort();
}
