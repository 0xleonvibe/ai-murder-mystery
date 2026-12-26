// Points and boxes. In px, unless it says otherwise.

import { clamp } from '../../../lib/math.ts';

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** From percent of a picture. */
export const toPx = ({ x, y }: Point, { width, height }: Size): Point => ({ x: (x / 100) * width, y: (y / 100) * height });

export const around = ({ x, y }: Point, across: number, down = across): Box => ({ left: x - across, top: y - down, right: x + across, bottom: y + down });

export const grown = ({ left, top, right, bottom }: Box, by: number): Box => ({ left: left - by, top: top - by, right: right + by, bottom: bottom + by });

export const areaOf = ({ left, top, right, bottom }: Box): number => Math.max(0, right - left) * Math.max(0, bottom - top);

/** The area that two boxes have in common. */
export const shared = (a: Box, b: Box): number => areaOf({
  left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom),
});

/** The first of those at the least distance, or with the least of anything. */
export function closest<T>(items: readonly T[], distance: (item: T) => number): T | undefined {
  return items.reduce<{ item: T; at: number } | undefined>((best, item) => {
    const at = distance(item);
    return best && best.at <= at ? best : { item, at };
  }, undefined)?.item;
}

/** How far a thing has to move to lie between two limits. Of one that is too large, `mark` comes to lie in the middle. */
export function wayInto(from: number, to: number, mark: number, low: number, high: number): number {
  if (to - from > high - low) return (low + high) / 2 - mark;
  return Math.max(0, low - from) + Math.min(0, high - to);
}

/** Nothing is more exact than this: neither a sum of fractions, nor where a browser scrolls to. */
const HAIR_PX = 0.5;

/**
 * The shortest way for a point into a room, so far from its edges, and out from under the lids that lie there.
 * @param reach from the furthest it can move to the left and up, to the furthest to the right and down. If that is not enough, it stays under a lid, or outside.
 */
export function wayToSee({ x, y }: Point, room: Box, lids: readonly Box[], reach: Box, margin = 0): Point {
  const within = (by: Point): Point => ({ x: clamp(by.x, reach.left, reach.right), y: clamp(by.y, reach.top, reach.bottom) });
  const isIn = (by: Point, { left, top, right, bottom }: Box) => x + by.x > left && x + by.x < right && y + by.y > top && y + by.y < bottom;
  const isHidden = (by: Point) => lids.some(lid => isIn(by, grown(lid, -HAIR_PX)));
  const straight = within({ x: wayInto(x - margin, x + margin, x, room.left, room.right), y: wayInto(y - margin, y + margin, y, room.top, room.bottom) });
  if (!isHidden(straight)) return straight;
  const aside = lids.flatMap(({ left, top, right, bottom }) => [
    { ...straight, x: left - x }, { ...straight, x: right - x }, { ...straight, y: top - y }, { ...straight, y: bottom - y },
  ]).map(within);
  return closest(aside.filter(by => isIn(by, grown(room, HAIR_PX)) && !isHidden(by)), by => Math.hypot(by.x, by.y)) ?? straight;
}
