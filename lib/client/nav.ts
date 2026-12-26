'use client';

// Which screen is open during the investigation. In every other stage `view.stage` says what is shown.

import { useMemo, useSyncExternalStore } from 'react';

import { MAP, back, closeLayer, currentAddress, exists, go, openLayer, readPlace, subscribe, type Place, type Screen } from './back-stack.ts';
import { useCase } from './case-store.ts';

export type { FileTab, Place, Screen } from './back-stack.ts';

/** The five entries of the navigation bar. */
export type Section = Exclude<Screen, 'scene' | 'person'>;

/** A piece of evidence that is looked at closely, wherever that happens: `openLayer(IN_HAND + id)`. */
export const IN_HAND = 'card:';

const sectionOf = (screen: Screen): Section => (screen === 'scene' ? 'map' : screen === 'person' ? 'talk' : screen);

type Nav = Place & { section: Section; go: typeof go; openLayer: typeof openLayer; closeLayer: typeof closeLayer; back: typeof back };

/**
 * The open screen and the ways to another one. The shell of the room calls this in every stage, not only while there is
 * something to navigate: a new stage starts at the map with all layers closed, and somebody has to be listening.
 */
export function useNav(): Nav {
  const address = useSyncExternalStore(subscribe, currentAddress, () => '');
  const place = useMemo(() => readPlace(address), [address]);
  const shown = exists(place, useCase());
  return useMemo(() => {
    const open = shown ? place : MAP;
    return { ...open, section: sectionOf(open.screen), go, openLayer, closeLayer, back };
  }, [place, shown]);
}
