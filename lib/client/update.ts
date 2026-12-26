'use client';

import { create } from 'zustand';

const useOutdated = create<boolean>(() => false);

const reload = () => window.location.reload();

/** Loads the new version (the screen is in the URL and progress on the server), or null while this one is current. */
export function useUpdate(): (() => void) | null {
  return useOutdated() ? reload : null;
}

/** /sw.js is never cached and carries the id of the build that serves it (next.config.ts). */
async function compareBuilds(): Promise<void> {
  if (document.hidden) return;
  try {
    const response = await fetch('/sw.js', { method: 'HEAD', cache: 'no-store' });
    const served = response.headers.get('x-build');
    if (served && served !== process.env.BUILD_ID) useOutdated.setState(true);
  } catch {
    // Offline. The next return to the page asks again.
  }
}

/**
 * Started once by <DeviceRoot>. A page on a tablet stays open for days and never notices a new release by itself, so it
 * looks whenever it comes back to the front. The service worker needs https; everything else works without it.
 */
export function trackUpdates(): () => void {
  if (process.env.NODE_ENV !== 'production') return () => undefined;
  navigator.serviceWorker?.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => undefined);
  document.addEventListener('visibilitychange', compareBuilds);
  return () => document.removeEventListener('visibilitychange', compareBuilds);
}
