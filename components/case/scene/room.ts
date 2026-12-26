// Where things are on the screen, in px of the screen as it is laid out: whatever is moving counts as having arrived.

import type { RefObject } from 'react';

import type { HotspotRect } from '@/types/case';

import { grown, wayToSee, type Box, type Point, type Size } from './box';

export interface Viewport {
  /** Holds the picture. */
  camera: RefObject<HTMLElement | null>;
  /** Covers the part of the screen that nothing else covers. */
  room: RefObject<HTMLElement | null>;
}
/** What somebody is looking at: a thing in the picture, and a point in it. Both in percent of the picture. */
export interface Sight {
  rect: HotspotRect;
  at: Point;
}
/** The same on the screen. */
export interface Thing extends Box, Point {}

/** A fingertip, or a mark, is this large around its middle. */
const TIP_PX = 24;
/** Of a large thing, this much around the finger is what is being looked at. */
const REACH_PX = 130;

export const boxOf = ({ offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight }: HTMLElement): Box => (
  { left, top, right: left + offsetWidth, bottom: top + offsetHeight }
);

export const scrollerIn = (camera: HTMLElement): HTMLElement => camera.querySelector<HTMLElement>('.scene-view')!;
export const pictureIn = (camera: HTMLElement): HTMLElement => camera.querySelector<HTMLElement>('.scene-picture')!;

/** Where in its picture somebody has tapped, in percent, and how large that picture is. */
export function positionIn({ currentTarget, clientX, clientY }: { currentTarget: Element; clientX: number; clientY: number }): { at: Point; picture: Size } {
  const { left, top, width, height } = currentTarget.closest('.scene-picture')!.getBoundingClientRect();
  return { at: { x: ((clientX - left) / width) * 100, y: ((clientY - top) / height) * 100 }, picture: { width, height } };
}

/** Where a point of the picture is in the view, given in percent. */
export function inView({ x, y }: Point, scroller: HTMLElement): Point {
  const { offsetLeft, offsetWidth, offsetHeight } = pictureIn(scroller);
  return { x: offsetLeft + (x / 100) * offsetWidth - scroller.scrollLeft, y: (y / 100) * offsetHeight - scroller.scrollTop };
}

/** What lies on the picture, and so much around it that a fingertip fits beside it. In the dark the people have stepped back. */
export const lidsOn = (room: HTMLElement): Box[] => (
  [...room.parentElement!.querySelectorAll<HTMLElement>(':scope > :is(.search-title, .search-lens), :scope:not([data-dark]) > .search-people')]
    .map(lid => grown(boxOf(lid), TIP_PX))
);

/**
 * How far the picture has to be scrolled for a point of it to be seen, so far from the edges. That is as far as the
 * picture goes, so a corner may stay outside.
 */
export function wayTo(point: Point, { camera, room }: Viewport, margin = 0): Point {
  const scroller = scrollerIn(camera.current!), free = room.current!;
  const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = scroller;
  // The point moves against the way it is scrolled.
  const reach = { left: scrollLeft + clientWidth - scrollWidth, top: scrollTop + clientHeight - scrollHeight, right: scrollLeft, bottom: scrollTop };
  const { x, y } = wayToSee(inView(point, scroller), boxOf(free), lidsOn(free), reach, margin);
  return { x: -x, y: -y };
}

/** Or as well as it ever will be. */
export function isInSight(point: Point, viewport: Viewport): boolean {
  const { x, y } = wayTo(point, viewport);
  return Math.abs(x) < 1 && Math.abs(y) < 1;
}

/** Scrolls until a point of the picture is as near to the middle as it gets. */
export function bringToMiddle(point: Point, { camera, room }: Viewport, behavior: ScrollBehavior): void {
  const scroller = scrollerIn(camera.current!), { x, y } = inView(point, scroller), { left, top, right, bottom } = boxOf(room.current!);
  scroller.scrollBy({ left: x - (left + right) / 2, top: y - (top + bottom) / 2, behavior });
}

/**
 * Where the picture has to be scrolled to for something to be seen, and where that is on the screen then. What has been
 * touched is in sight as a rule, and nothing moves. The answer is the same all the way there.
 */
export function approach({ rect: { x, y, w, h }, at }: Sight, viewport: Viewport): { scroll: Point; thing: Thing } {
  const scroller = scrollerIn(viewport.camera.current!), by = wayTo(at, viewport, TIP_PX), point = inView(at, scroller);
  const start = inView({ x, y }, scroller), end = inView({ x: x + w, y: y + h }, scroller);
  return {
    scroll: { x: scroller.scrollLeft + by.x, y: scroller.scrollTop + by.y },
    thing: {
      x: point.x - by.x,
      y: point.y - by.y,
      left: Math.max(start.x, point.x - REACH_PX) - by.x,
      top: Math.max(start.y, point.y - REACH_PX) - by.y,
      right: Math.min(end.x, point.x + REACH_PX) - by.x,
      bottom: Math.min(end.y, point.y + REACH_PX) - by.y,
    },
  };
}
