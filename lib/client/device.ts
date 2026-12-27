'use client';

import { useSyncExternalStore } from 'react';

/** iPads introduce themselves as Macs; only the touch screen gives them away. */
export function isIpad(): boolean {
  return /Macintosh|iPad/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}

/** Opened from the home screen, not in a browser tab. */
export function isInstalled(): boolean {
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return true;
  // A tab that went fullscreen matches the second query as well.
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement);
}

// ───────────────────────── fullscreen ─────────────────────────

/**
 * Browser tabs on Android, whose larger tablets call themselves Linux. An iPad could do it too, but lays a close button
 * over the page and leaves on the first swipe down.
 */
function canFullscreen(): boolean {
  return document.fullscreenEnabled && window.matchMedia('(pointer: coarse)').matches && !isIpad() && !isInstalled();
}

/** Call it inside a click handler. Does nothing on devices without a fullscreen worth having. */
export function enterFullscreen(): void {
  if (!canFullscreen() || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}

function onFullscreenChange(notify: () => void): () => void {
  document.addEventListener('fullscreenchange', notify);
  return () => document.removeEventListener('fullscreenchange', notify);
}

/** null = not available here: leave the switch out. */
export function useFullscreen(): { active: boolean; toggle: () => void } | null {
  const active = useSyncExternalStore(onFullscreenChange, () => (canFullscreen() ? !!document.fullscreenElement : null), () => null);
  if (active === null) return null;
  return { active, toggle: () => (active ? void document.exitFullscreen() : enterFullscreen()) };
}

// ───────────────────────── page-wide rules, started once by <DeviceRoot> ─────────────────────────

/**
 * From iPadOS 26 on, a home-screen app can be a small window whose close button lies on the top left corner of the
 * page, while the safe area still says 0. `--wc-top` and `--wc-left` hold the space it needs (0 otherwise).
 */
export function trackWindowControls(): () => void {
  const smallerThanScreen = (side: typeof Math.max) => side(screen.width, screen.height) - side(innerWidth, innerHeight) >= 40;
  const update = () => {
    const windowed = isIpad() && isInstalled() && (smallerThanScreen(Math.max) || smallerThanScreen(Math.min));
    document.documentElement.style.setProperty('--wc-top', windowed ? '44px' : '0px');
    document.documentElement.style.setProperty('--wc-left', windowed ? '76px' : '0px');
  };
  update();
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

/**
 * A long press belongs to the game. Fields keep the menu for pasting, a picture marked `data-savable` the one for saving,
 * and a mouse keeps its right button.
 */
export function blockTouchMenu(): () => void {
  const block = (event: PointerEvent) => {
    const savable = event.target instanceof Element && event.target.closest('[data-savable]');
    if (event.pointerType !== 'mouse' && !savable && !isTextField(event.target)) event.preventDefault();
  };
  document.addEventListener('contextmenu', block);
  return () => document.removeEventListener('contextmenu', block);
}

export function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea'));
}
