'use client';

import { useEffectEvent, useLayoutEffect, useState } from 'react';

import { clamp } from '@/lib/math';

import { closest, type Box, type Point } from './box';
import { boxOf, inView, isInSight, lidsOn, scrollerIn, wayTo, type Viewport } from './room';

export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** A light at the edge of the view: the picture has to move that way for something that is left to be seen. */
export interface Beyond extends Point {
  id: string;
  edge: Edge;
  /** The nearest thing there, in percent of the picture. */
  mark: Point;
}
const EDGES: readonly Edge[] = ['left', 'right', 'top', 'bottom'];

/** Half of the light. It keeps so far from the edge. */
const HALF_PX = 30;

/** Where nothing is in the way on a line, as near as possible to where something would like to be. */
function freePlace(wanted: number, taken: readonly (readonly [from: number, to: number])[], low: number, high: number): number {
  const isFree = (at: number) => at >= low && at <= high && taken.every(([from, to]) => at <= from || at >= to);
  return closest([wanted, ...taken.flat()].filter(isFree), at => Math.abs(at - wanted)) ?? wanted;
}

/** The one that a finger is on. */
export const lightUnder = (finger: Point, lights: readonly Beyond[]): Beyond | undefined => (
  lights.find(({ x, y }) => Math.abs(finger.x - x) <= HALF_PX && Math.abs(finger.y - y) <= HALF_PX)
);

const edgeOn = ({ x, y }: Point): Edge => (Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'top' : 'bottom'));

/** One at every edge that something lies behind. */
function lightsAround(marks: readonly Point[], viewport: Viewport): Beyond[] {
  const beyond = marks.filter(mark => !isInSight(mark, viewport)).map(mark => ({ mark, way: wayTo(mark, viewport) }));
  return EDGES.flatMap(edge => {
    const next = closest(beyond.filter(({ way }) => edgeOn(way) === edge), ({ way }) => Math.hypot(way.x, way.y));
    return next ? [{ id: `${edge} ${next.mark.x}`, edge, mark: next.mark, ...placeAt(edge, next.mark, viewport) }] : [];
  });
}

/** At the height of what it comes from, as far as nothing lies there. */
function placeAt(edge: Edge, mark: Point, viewport: Viewport): Point {
  const room = viewport.room.current!, { left, top, right, bottom } = boxOf(room), at = inView(mark, scrollerIn(viewport.camera.current!));
  const within: Box = { left: left + HALF_PX, top: top + HALF_PX, right: right - HALF_PX, bottom: bottom - HALF_PX };
  const taken = lidsOn(room);
  if (edge === 'left' || edge === 'right') {
    const x = within[edge];
    const rows = taken.filter(box => x > box.left && x < box.right).map(box => [box.top, box.bottom] as const);
    return { x, y: freePlace(clamp(at.y, within.top, within.bottom), rows, within.top, within.bottom) };
  }
  const y = within[edge];
  const columns = taken.filter(box => y > box.top && y < box.bottom).map(box => [box.left, box.right] as const);
  return { x: freePlace(clamp(at.x, within.left, within.right), columns, within.left, within.right), y };
}

/**
 * On which sides there are more of these places: a picture is often much wider than the screen, and whoever has not moved
 * it yet takes what is in view for all there is.
 * @param marks in percent of the picture
 */
export function useBeyond(marks: readonly Point[], viewport: Viewport, dark: boolean): readonly Beyond[] {
  const { camera, room } = viewport;
  const [beyond, setBeyond] = useState<readonly Beyond[]>([]);
  const look = useEffectEvent(() => {
    const now = lightsAround(marks, viewport);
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
