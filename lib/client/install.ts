'use client';

import { create } from 'zustand';

import { isInstalled, isIpad } from './device.ts';
import { readStored, writeStored } from './storage.ts';

/** Chrome's offer to install the page. Not in the DOM typings, because it is not a standard. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

const HINT_KEY = 'mm:install-hint-seen';

const useInstallState = create<{ offer: InstallOffer | null; byHand: boolean; hintSeen: boolean }>(() => ({
  offer: null, byHand: false, hintSeen: false,
}));

/** Started once by <DeviceRoot>. */
export function trackInstall(): () => void {
  useInstallState.setState({
    byHand: (isIpad() || /iPhone/.test(navigator.userAgent)) && !isInstalled(),
    hintSeen: readStored(HINT_KEY) === true,
  });
  const tracking = new AbortController();
  const { signal } = tracking;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); // or Chrome lays its own banner over the game
    useInstallState.setState({ offer: event as InstallOffer });
  }, { signal });
  window.addEventListener('appinstalled', () => useInstallState.setState({ offer: null }), { signal });
  return () => tracking.abort();
}

export type InstallOption =
  /** Show a button「安装」. */
  | { kind: 'button'; install: () => void }
  /** iPad and iPhone: only the player can do it. Show「分享 → 添加到主屏幕」; on the home screen only until `hintSeen`. */
  | { kind: 'guide'; hintSeen: boolean; markSeen: () => void };

/** null = already installed, or not possible here: show nothing. */
export function useInstall(): InstallOption | null {
  const { offer, byHand, hintSeen } = useInstallState();
  if (offer) {
    return {
      kind: 'button',
      install: () => {
        useInstallState.setState({ offer: null }); // good for one question only
        void offer.prompt();
      },
    };
  }
  if (!byHand) return null;
  return {
    kind: 'guide',
    hintSeen,
    markSeen: () => {
      writeStored(HINT_KEY, true);
      useInstallState.setState({ hintSeen: true });
    },
  };
}
