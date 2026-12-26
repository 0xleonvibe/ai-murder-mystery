'use client';

import { useEffectEvent, useLayoutEffect } from 'react';

import { useStage, type Layout } from '@/components/kit';

import type { Box, Point } from './box';
import { approach, boxOf, scrollerIn, type Sight, type Thing, type Viewport } from './room';

/** What there is to go by when something is laid down. */
export interface Surroundings {
  thing: Thing;
  /** The part of the screen that nothing else covers. */
  free: Box;
  layout: Layout;
  /** Holds the picture, and may be moved aside. It goes back by itself. */
  camera: HTMLElement;
  /** Where the picture is scrolled to, or is going to be in a moment. */
  scroll: Point;
}

/** Lays something down next to what it tells about, before it is painted, and again whenever the screen has changed. */
export function useBeside(sight: Sight, viewport: Viewport, lay: (surroundings: Surroundings) => void): void {
  const { camera, room } = viewport;
  const { layout, reducedMotion } = useStage();
  const arrange = useEffectEvent((behavior: ScrollBehavior) => {
    const picture = camera.current!, { scroll, thing } = approach(sight, viewport);
    scrollerIn(picture).scrollTo({ left: scroll.x, top: scroll.y, behavior: reducedMotion ? 'instant' : behavior });
    lay({ thing, free: boxOf(room.current!), layout, camera: picture, scroll });
  });

  useLayoutEffect(() => { arrange('smooth'); }, [sight.at.x, sight.at.y]);

  // The stage and the picture have been watching for longer: they are done with a new size when this one hears of it.
  useLayoutEffect(() => {
    let isKnown = false;
    const sizes = new ResizeObserver(() => {
      // The first report only says how large it is now.
      if (isKnown) arrange('instant');
      isKnown = true;
    });
    sizes.observe(room.current!);
    return () => sizes.disconnect();
  }, [room]);

  useLayoutEffect(() => {
    const picture = camera.current!;
    return () => { picture.style.translate = ''; };
  }, [camera]);
}
