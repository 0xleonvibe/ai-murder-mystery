'use client';

import { useLayoutEffect, useMemo, useState, type RefObject } from 'react';

import type { HotspotView, Id } from '@/types/case';

import type { Point, Size } from './box';
import { namesOf, type Side } from './placeNames';
import { pictureIn } from './room';
import { heartOf, marksOf, type Place } from './spots';

interface Marks {
  /** Where the mark of each place stands, in percent of the picture as large as it is shown just now. */
  marks: ReadonlyMap<Id, Point>;
  /** And where its name is written. */
  sides: ReadonlyMap<Id, Side>;
}

/**
 * @param places everything that a finger can mean
 * @param spots those of them that have a name
 * @param camera holds the picture
 */
export function useMarks(places: readonly Place[], spots: readonly HotspotView[], camera: RefObject<HTMLElement | null>): Marks {
  const [picture, setPicture] = useState<Size>();
  useLayoutEffect(() => {
    const element = pictureIn(camera.current!);
    const sizes = new ResizeObserver(() => setPicture({ width: element.offsetWidth, height: element.offsetHeight }));
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [camera]);
  return useMemo(() => {
    if (!picture) return { marks: new Map(places.map(({ id, rect }) => [id, heartOf(rect)])), sides: new Map() };
    const marks = marksOf(places, picture);
    return { marks, sides: namesOf(spots, marks, picture) };
  }, [places, spots, picture]);
}
