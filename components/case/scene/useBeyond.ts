'use client';

import { useEffectEvent, useLayoutEffect, useState } from 'react';

import { clamp } from '@/lib/math';

import { closest, type Box, type Point } from './box';
import { boxOf, inView, isInSight, lidsOn, scrollerIn, wayTo, type Viewport } from './room';

export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** A light at the edge of the view: the picture has to move that way for something that is left to be seen. */
export interface Beyond extends Point {
  edge: Edge;
  /** What it comes from, in percent of the picture. */
  mark: Point;
}

/** Half of the light. It keeps so far from the edge. */
const HALF_PX = 30;

/** Where nothing is in the way on a line, as near as possible to where something would like to be. */
function freePlace(wanted: number, taken: readonly (readonly [from: number, to: number])[], low: number, high: number): number {
  const isFree = (at: number) => at >= low && at <= high && taken.every(([from, to]) => at <= from || at >= to);
  return closest([wanted, ...taken.flat()].filter(isFree), at => Math.abs(at - wanted)) ?? wanted;
}

function lightFor(marks: readonly Point[], viewport: Viewport): Beyond | undefined {
  const next = closest(marks.map(mark => ({ mark, ...wayTo(mark, viewport) })), ({ x, y }) => Math.hypot(x, y));
  if (!next || marks.some(mark => isInSight(mark, viewport))) return undefined;

  const room = viewport.room.current!, { left, top, right, bottom } = boxOf(room), at = inView(next.mark, scrollerIn(viewport.camera.current!));
  const within: Box = { left: left + HALF_PX, top: top + HALF_PX, right: right - HALF_PX, bottom: bottom - HALF_PX };
  const taken = lidsOn(room);
  if (Math.abs(next.x) >= Math.abs(next.y)) {
    const edge = next.x < 0 ? 'left' : 'right', x = within[edge];
    const rows = taken.filter(box => x > box.left && x < box.right).map(box => [box.top, box.bottom] as const);
    return { mark: next.mark, edge, x, y: freePlace(clamp(at.y, within.top, within.bottom), rows, within.top, within.bottom) };
  }
  const edge = next.y < 0 ? 'top' : 'bottom', y = within[edge];
  const columns = taken.filter(box => y > box.top && y < box.bottom).map(box => [box.left, box.right] as const);
  return { mark: next.mark, edge, x: freePlace(clamp(at.x, within.left, within.right), columns, within.left, within.right), y };
}

/**
 * Where the nearest of these places is when none of them can be seen: a picture is often much wider than the screen, and
 * whoever has found everything in view takes it for all there is.
 * @param marks in percent of the picture
 */
export function useBeyond(marks: readonly Point[], viewport: Viewport, dark: boolean): Beyond | undefined {
  const { camera, room } = viewport;
  const [beyond, setBeyond] = useState<Beyond>();
  const look = useEffectEvent(() => {
    const now = lightFor(marks, viewport);
    setBeyond(before => (JSON.stringify(before) === JSON.stringify(now) ? before : now));
  });
  // The observer reports at once, so other marks, and the dark, need no more than another one.
  const places = marks.map(({ x, y }) => `${x} ${y}`).join();
  useLayoutEffect(() => {
    const scroller = scrollerIn(camera.current!), sizes = new ResizeObserver(() => look());
    const onScroll = () => look();
    sizes.observe(room.current!);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [camera, room, places, dark]);
  return beyond;
}
