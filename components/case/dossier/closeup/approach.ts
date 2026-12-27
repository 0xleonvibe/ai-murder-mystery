// A detail and the note about it: how large the ring round it is, how near the thing is brought, and where both are held.

import { clamp } from '../../../../lib/math.ts';
import { NEAR, type Place } from './pose.ts';

export interface Size {
  width: number;
  height: number;
}

interface Frame extends Size {
  left: number;
  top: number;
}

/** The ring round a detail (px). It is never too small for a finger, and never larger than four tenths of the picture. */
export function ringAround({ halfWidth, halfHeight }: Place, detail: { w: number; h: number } | undefined, least: Size): Size {
  const [across, down] = [detail?.w ?? 0, detail?.h ?? 0].map(part => Math.min(part * 1.35, 0.4) * 2);
  return { width: Math.max(least.width, across * halfWidth), height: Math.max(least.height, down * halfHeight) };
}

/** When the thing comes nearer, its ring grows by this part of it: otherwise the stroke would become very thick. */
const GROWTH = 0.55;
export const grownAt = (zoom: number): number => 1 + (zoom - 1) * GROWTH;

/** Where the middle of a ring is held, in parts of the frame, and the room that a long note needs (px). */
const HELD = { beside: { at: 0.26, note: 330 }, above: { at: 0.23, note: 300 } };
/** On a small screen the ring gets at least this part of the frame. */
const SHARE = 0.44;
const GAP_PX = 16;

/**
 * A ring next to its note, or above it: how near the thing is brought, where the middle of the ring goes, and where in the
 * frame the note begins. For a large ring the note moves on. If that is not enough, the thing is brought less near.
 */
export function closeTo(ring: Size, frame: Frame, beside: boolean): { zoom: number; x: number; y: number; note: number } {
  const { at, note } = HELD[beside ? 'beside' : 'above'];
  const [length, breadth, long, broad] = beside ? [ring.width, ring.height, frame.width, frame.height] : [ring.height, ring.width, frame.height, frame.width];
  const free = Math.max(long - note, long * SHARE) - GAP_PX;
  const zoom = clamp(1 + (Math.min(free / length, broad / breadth) - 1) / GROWTH, 1, NEAR);
  const half = (length * grownAt(zoom)) / 2, middle = Math.min(Math.max(at * long, half), free - half);
  const [x, y] = beside ? [middle, broad / 2] : [broad / 2, middle];
  return { zoom, x: frame.left + x, y: frame.top + y, note: middle + half + GAP_PX };
}
