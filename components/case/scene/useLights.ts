'use client';

import { useState } from 'react';

import { feedback } from '@/components/kit';
import { useSettings } from '@/lib/client/settings';
import type { HotspotView, Id } from '@/types/case';

import type { Point, Size } from './box';
import { isInSight, type Viewport } from './room';
import { spotNear } from './spots';
import { useBeyond } from './useBeyond';
import { useGlints } from './useGlints';

/** A tap this close to something makes it glint. */
const NEAR_PX = 120;

interface Attention {
  /** The player is busy with something else: nothing glints. */
  busy: boolean;
  /** Something lies open, and the lens waits. */
  reading: boolean;
}

/** What helps to find things: the lens, the lamp in the hand, a glint now and then, and a light from where nobody has looked. */
export function useLights(spots: readonly HotspotView[], marks: ReadonlyMap<Id, Point>, viewport: Viewport, { busy, reading }: Attention) {
  const alwaysShown = useSettings(settings => settings.showHotspots);
  const [lens, setLens] = useState(false), [held, setHeld] = useState(false);
  const dark = held || (lens && !reading), lit = dark || alwaysShown;
  const unseen = spots.filter(({ done }) => !done);
  const beyond = useBeyond(unseen.map(({ id }) => marks.get(id)!), viewport, dark);
  // The lights at the edges take their turn like the places.
  const [glints, glint] = useGlints(() => [
    ...unseen.map(({ id }) => id).filter(id => isInSight(marks.get(id)!, viewport)),
    ...beyond.map(({ id }) => id),
  ], !busy && !lit);

  /** With its sound, if it goes on. */
  const hold = (put: (on: boolean) => void) => (on: boolean) => {
    put(on);
    if (on) feedback('discover');
  };
  return {
    lens,
    setLens: hold(setLens),
    /** The lamp under a finger that stays down. */
    held,
    setHeld: hold(setHeld),
    /** All around is dark, and what there is to find shows itself. */
    dark,
    lit,
    glints,
    beyond: busy ? [] : beyond,
    /** There was nothing where somebody has tapped. */
    hint(touched: Point, picture: Size): void {
      setLens(false);
      const near = spotNear(unseen, touched, picture, NEAR_PX);
      if (near) glint(near.id);
      else for (const { id } of beyond) glint(id);
    },
  };
}
