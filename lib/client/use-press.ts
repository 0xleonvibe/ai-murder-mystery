'use client';

import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

const HOLD_MS = 450;
const SLOP_PX = 10;

export interface PressHandlers {
  /** A short press, Enter or the space bar. With nested presses only the innermost one gets it. */
  onTap?: (event: MouseEvent<HTMLElement>) => void;
  /** The finger has rested for 450 ms. Followed by exactly one `onHoldEnd`, whatever ends it. */
  onHoldStart?: () => void;
  onHoldEnd?: () => void;
}

/**
 * Browsers send a click even after a long press or a drag. Nobody may take it for a tap, nested elements included, so
 * it is stopped before the page sees it.
 */
function swallowNextClick(): void {
  const armed = new AbortController();
  const options = { capture: true, signal: armed.signal };
  window.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    armed.abort();
  }, options);
  window.addEventListener('pointerdown', () => armed.abort(), options);
  setTimeout(() => armed.abort(), 400);
}

/**
 * Follows one finger until it is lifted and reports a hold. Listens on the window, because the finger may leave the
 * element, a second one may come down anywhere, and the element may be gone before the finger is: the click that follows
 * would then press whatever has come there. Returns a function that ends the press early.
 */
function trackPress(down: PointerEvent, onHold: (() => void) | undefined, onHoldEnd: () => void): () => void {
  let phase: 'pressed' | 'held' | 'cancelled' = 'pressed';
  const tracking = new AbortController();
  const { signal } = tracking;
  const timer = onHold && setTimeout(() => {
    phase = 'held';
    onHold();
  }, HOLD_MS);

  function cancel(): void {
    clearTimeout(timer);
    const wasHeld = phase === 'held';
    phase = 'cancelled';
    if (wasHeld) onHoldEnd();
  }
  function finish(): void {
    tracking.abort();
    cancel();
  }
  const isSame = (event: PointerEvent) => event.pointerId === down.pointerId;

  window.addEventListener('pointermove', event => {
    if (phase !== 'pressed' || !isSame(event)) return;
    if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > SLOP_PX) cancel();
  }, { capture: true, signal });
  // A second finger. The same pointer going down again is a mouse that was released outside the window.
  window.addEventListener('pointerdown', event => (isSame(event) ? finish() : cancel()), { capture: true, signal });
  window.addEventListener('pointerup', event => {
    if (!isSame(event)) return;
    if (phase !== 'pressed') swallowNextClick();
    finish();
  }, { capture: true, signal });
  // Taken over by the system or by scrolling: no click will follow.
  window.addEventListener('pointercancel', event => { if (isSame(event)) finish(); }, { capture: true, signal });
  window.addEventListener('blur', finish, { signal });
  return cancel;
}

/** `<button {...usePress({ onTap, onHoldStart, onHoldEnd })}>`. Long presses are detected here and nowhere else. */
export function usePress(handlers: PressHandlers) {
  const latest = useRef(handlers);
  const release = useRef<() => void>(undefined);
  useEffect(() => { latest.current = handlers; });
  useEffect(() => () => release.current?.(), []);

  return useMemo(() => ({
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (!event.isPrimary || event.button !== 0) return;
      const holdable = latest.current.onHoldStart && (() => latest.current.onHoldStart?.());
      release.current = trackPress(event.nativeEvent, holdable, () => latest.current.onHoldEnd?.());
    },
    onClick(event: MouseEvent<HTMLElement>) {
      if (!latest.current.onTap) return;
      event.stopPropagation();
      latest.current.onTap(event);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.target !== event.currentTarget) return;
      // A button clicks by itself, but over and over while Enter is held down.
      if (event.currentTarget instanceof HTMLButtonElement && !event.repeat) return;
      event.preventDefault();
      if (!event.repeat) event.currentTarget.click();
    },
  }), []);
}
