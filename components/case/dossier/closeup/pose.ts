// Where a thing is and how it is turned, and what that means on the screen. The renderer does the same sums on the
// graphics chip (relief.ts); here they are for whatever is drawn on top of it: rings, notes, the cord.

import type { Body } from './body';

export interface Pose {
  /** Radians. The side that faces the player follows the finger: right with a positive yaw, down with a positive pitch. */
  yaw: number;
  pitch: number;
  zoom: number;
  /** Pixels away from the middle of its place. */
  x: number;
  y: number;
  /** 0 = lies on the desk, 1 = in the hand. */
  lift: number;
}

export const REST: Pose = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, lift: 0 };
/** How it comes onto the desk. Turned and held up high, a part of it is near to the eye: this small, it stays within its place. */
export const ARRIVING: Pose = { ...REST, yaw: -0.42, pitch: 0.2, zoom: 0.82, lift: 2.4 };
/** `zoom` when it is brought as near as can be. */
export const NEAR = 2.15;

/** Its place on the screen: the middle, and half its size there when it is not enlarged. In CSS pixels. */
export interface Place {
  cx: number;
  cy: number;
  halfWidth: number;
  halfHeight: number;
}

export interface Seat extends Place {
  body: Body;
}

/** Height of the relief and distance of the eye, both in sizes of the thing. */
export const DEPTH = 0.15;
export const EYE = 2.5;
const LIFTED = 0.05;

export const sizeOf = ({ halfWidth, halfHeight }: Place): number => Math.max(halfWidth, halfHeight) * 2;
export const scaleOf = ({ zoom, lift }: Pose): number => zoom * (1 + lift * LIFTED);

/** The point of the picture everything turns around: the middle of what is visible of it. */
export const pivotOf = ({ box }: Body) => ({ u: (box.left + box.right) / 2, v: (box.top + box.bottom) / 2 });

/** Fits the visible part of a thing into a box. */
export function seat(body: Body, box: { left: number; top: number; width: number; height: number }): Seat {
  const across = body.box.right - body.box.left, down = body.box.bottom - body.box.top;
  const width = Math.min(box.width / across, (box.height / down) * body.ratio);
  return { body, cx: box.left + box.width / 2, cy: box.top + box.height / 2, halfWidth: width / 2, halfHeight: width / body.ratio / 2 };
}

/** Where a point of the thing is seen, `height` 0–1 above the picture plane. */
export function project(pose: Pose, place: Seat, at: { u: number; v: number }, height: number): { x: number; y: number } {
  const pivot = pivotOf(place.body), size = sizeOf(place);
  const x = (at.u - pivot.u) * 2 * place.halfWidth, y = (at.v - pivot.v) * 2 * place.halfHeight, z = height * DEPTH * size;
  const [sy, cy, sp, cp] = [Math.sin(pose.yaw), Math.cos(pose.yaw), Math.sin(pose.pitch), Math.cos(pose.pitch)];
  const depth = z * cy - x * sy;
  const scale = scaleOf(pose) / (1 - (depth * cp - y * sp) / (EYE * size));
  return { x: place.cx + pose.x + (x * cy + z * sy) * scale, y: place.cy + pose.y + (y * cp + depth * sp) * scale };
}

/** The same for a flat piece of HTML of its size, whose middle lies on `cx`, `cy`. */
export function transformOf(pose: Pose, place: Seat): string {
  return `translate(${pose.x}px, ${pose.y}px) scale(${scaleOf(pose)}) perspective(${EYE * sizeOf(place)}px) rotateX(${-pose.pitch}rad) rotateY(${pose.yaw}rad)`;
}
