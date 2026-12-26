// Which suspicious place a finger means, and where the mark of each one belongs. The places are given in percent of the
// picture, but a fingertip has the same size on every screen, so everything is compared in px of the picture as it is shown.

import type { HotspotRect, HotspotView, Id, SceneView } from '@/types/case';

import { areaOf, closest, shared, toPx, type Box, type Point, type Size } from './box.ts';

/** Anything in the picture that a finger can mean. */
export interface Place {
  id: Id;
  rect: HotspotRect;
}
/** What a fingertip hits reliably. The same number is in Hotspot.css. */
const FINGER_PX = 44;
/** So much of a small thing has to lie within a large one to count as being in front of it. */
const IN_FRONT = 0.75;

const middleOf = ({ x, y, w, h }: HotspotRect): Point => ({ x: x + w / 2, y: y + h / 2 });
/** Where the thing in the box is: in its middle, as a rule. */
export const heartOf = (rect: HotspotRect): Point => rect.mark ?? middleOf(rect);

function boxOf(rect: HotspotRect, picture: Size, smallest = 0): Box {
  const { x, y } = toPx(middleOf(rect), picture);
  const halfWidth = Math.max(smallest, (rect.w / 100) * picture.width) / 2;
  const halfHeight = Math.max(smallest, (rect.h / 100) * picture.height) / 2;
  return { left: x - halfWidth, top: y - halfHeight, right: x + halfWidth, bottom: y + halfHeight };
}

const isInFront = (a: Box, b: Box): boolean => areaOf(a) < areaOf(b) && shared(a, b) >= areaOf(a) * IN_FRONT;

/** 0 inside the box. */
const distanceTo = ({ left, top, right, bottom }: Box, { x, y }: Point): number => (
  Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
);

interface Candidate<T extends Place> {
  spot: T;
  box: Box;
  heart: Point;
}

const candidatesIn = <T extends Place>(spots: readonly T[], picture: Size): Candidate<T>[] => (
  spots.map(spot => ({ spot, box: boxOf(spot.rect, picture, FINGER_PX), heart: toPx(heartOf(spot.rect), picture) }))
);

function candidateAt<T extends Place>(candidates: readonly Candidate<T>[], point: Point): Candidate<T> | undefined {
  const away = ({ heart }: Candidate<T>) => Math.hypot(heart.x - point.x, heart.y - point.y);
  const touched = candidates.filter(({ box }) => distanceTo(box, point) === 0);
  const inFront = closest(touched.filter(({ box }) => !touched.some(other => isInFront(other.box, box))), away);
  const marked = closest(candidates.filter(candidate => candidate.spot.rect.mark && away(candidate) <= FINGER_PX / 2), away);
  return marked && (!inFront || away(marked) < away(inFront)) ? marked : inFront;
}

/**
 * The spot at a point. What is smaller than a fingertip reaches as far as one. A small thing in front of a large one
 * comes first; of two side by side it is the one whose heart is nearer. Right at a mark, a touch is for what is marked,
 * whatever box lies above it: a pouch on a doorstep belongs to the door that it was dropped at.
 */
export const spotAt = <T extends Place>(spots: readonly T[], at: Point, picture: Size): T | undefined => (
  candidateAt(candidatesIn(spots, picture), toPx(at, picture))?.spot
);

/** Something in the picture that somebody wants to look at. */
export interface Target {
  /** What has no name cannot be searched yet, and says why. */
  place: HotspotView | SceneView['notYet'][number];
  /** Where the finger came down, if that was not at the mark. */
  touched?: Point;
}

/**
 * What a finger wants to look at. With something open, most taps are only there to put it away: a place that has been
 * searched is then meant by its mark alone, or the player would keep coming back to the large ones.
 */
export function targetOf(places: readonly Target['place'][], marks: ReadonlyMap<Id, Point>, touched: Point, picture: Size, open?: Id): Target | undefined {
  const place = spotAt(places, touched, picture);
  if (!place || place.id === open) return undefined;
  const finger = toPx(touched, picture), mark = toPx(marks.get(place.id)!, picture);
  if (Math.hypot(finger.x - mark.x, finger.y - mark.y) <= FINGER_PX) return { place };
  return open && 'done' in place && place.done ? undefined : { place, touched };
}

/** The room a finger should have around a mark, in px. The first that can be had is taken. */
const ROOM_PX = [40, 30, 21, 14, 7, 0];
/** Enough for a mark right on its thing: as far as the smallest box reaches. */
const ENOUGH_PX = FINGER_PX / 2 - 1;
const AROUND: readonly Point[] = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), y: Math.sin((i * Math.PI) / 4) }));
/** So many points are looked at along each side of a thing. */
const STEPS = 24;

/**
 * Where the mark of each spot belongs, in percent: on the heart of it, unless a finger would find something else there.
 * Then it is the nearest place that leaves a finger some room.
 */
export function marksOf(spots: readonly Place[], picture: Size): Map<Id, Point> {
  const candidates = candidatesIn(spots, picture);
  return new Map(candidates.map(candidate => {
    const { spot, box: { left, top, right, bottom }, heart } = candidate;
    const isOwn = (x: number, y: number) => candidateAt(candidates, { x, y }) === candidate;
    const hasRoom = ({ x, y }: Point, room: number) => isOwn(x, y) && AROUND.every(way => isOwn(x + way.x * room, y + way.y * room));
    if (hasRoom(heart, ENOUGH_PX)) return [spot.id, heartOf(spot.rect)];

    const steps = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
    const away = ({ x, y }: Point) => Math.hypot(x - heart.x, y - heart.y);
    const points = steps
      .flatMap(across => steps.map(down => ({ x: left + (right - left) * across, y: top + (bottom - top) * down })))
      .sort((a, b) => away(a) - away(b));
    for (const room of ROOM_PX) {
      const free = points.find(point => hasRoom(point, room));
      if (free) return [spot.id, { x: (free.x / picture.width) * 100, y: (free.y / picture.height) * 100 }];
    }
    return [spot.id, heartOf(spot.rect)];
  }));
}

/** The spot nearest to a point beside all of them, but not further away than `reach` px. */
export function spotNear<T extends Place>(spots: readonly T[], at: Point, picture: Size, reach: number): T | undefined {
  const point = toPx(at, picture);
  const distance = ({ rect }: T) => distanceTo(boxOf(rect, picture), point);
  return closest(spots.filter(spot => distance(spot) <= reach), distance);
}

/** Small ones above large ones, as `z-index`. */
export function stackingOf(spots: readonly Place[]): Map<Id, number> {
  const size = ({ rect }: Place) => rect.w * rect.h;
  return new Map([...spots].sort((a, b) => size(b) - size(a)).map(({ id }, i) => [id, i + 1]));
}

/** What was taken is numbered in the order in which it was found, so that no number ever changes. */
export function numbersOf(spots: readonly HotspotView[], evidence: readonly { id: Id }[]): Map<Id, number> {
  const foundAt = ({ gave }: HotspotView) => evidence.findIndex(({ id }) => gave?.includes(id));
  return new Map(spots.filter(({ gave }) => gave).sort((a, b) => foundAt(a) - foundAt(b)).map(({ id }, i) => [id, i + 1]));
}

/** The first and the last of them, in percent across the picture. */
export function spanOf(spots: readonly Place[]): [from: number, to: number] | undefined {
  const across = spots.map(({ rect }) => heartOf(rect).x);
  return across.length ? [Math.min(...across), Math.max(...across)] : undefined;
}
