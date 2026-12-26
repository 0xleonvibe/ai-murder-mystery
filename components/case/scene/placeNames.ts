// Where the names of the places are written: each next to its own mark, off the marks of the others and off their names.
// All of them get their place at once, whether they have been seen or not, so that none of them ever moves.

import type { HotspotView, Id } from '@/types/case';

import { areaOf, around, shared, toPx, type Box, type Point, type Size } from './box.ts';

/** On which side of its mark. */
export interface Side {
  left: boolean;
  above: boolean;
}

/** From the middle of a mark to the nearest corner of its name. The same numbers are in Names.css. */
const ASIDE = { x: 26, y: 28 };
/** A chit with so many letters on it. It is not quite straight. */
const LETTER_PX = 16, MARGINS_PX = 24, HEIGHT_PX = 34;
/** Half of the ring round a place. */
const RING = { x: 39, y: 42 };
/** Further down, in percent, a name would get below what lies there: people, lens, navigation. */
const LOW = 60;

/** What it costs to cover so many px² of another name, or of another ring, to stick out of the picture, and to take the next best side. */
const COSTS = { name: 10, ring: 1, outside: 10, side: 150 };

/** One of the places a name could have. */
interface Way {
  side: Side;
  box: Box;
  /** Whatever the other names do. */
  cost: number;
}

function boxOf({ x, y }: Point, width: number, { left, above }: Side): Box {
  const nameLeft = left ? x - ASIDE.x - width : x + ASIDE.x, top = above ? y - ASIDE.y - HEIGHT_PX : y + ASIDE.y;
  return { left: nameLeft, top, right: nameLeft + width, bottom: top + HEIGHT_PX };
}

/** @param marks in percent of the picture */
export function namesOf(spots: readonly HotspotView[], marks: ReadonlyMap<Id, Point>, picture: Size): Map<Id, Side> {
  const frame = { left: 0, top: 0, right: picture.width, bottom: picture.height };
  const middles = spots.map(({ id }) => toPx(marks.get(id)!, picture)), rings = middles.map(middle => around(middle, RING.x, RING.y));
  const names = spots.map(({ id, label }, own): Way[] => {
    const width = [...label].length * LETTER_PX + MARGINS_PX, above = marks.get(id)!.y > LOW;
    return [{ left: false, above }, { left: true, above }, { left: false, above: !above }, { left: true, above: !above }].map((side, i) => {
      const box = boxOf(middles[own], width, side), hidden = rings.reduce((sum, ring, k) => (k === own ? sum : sum + shared(box, ring)), 0);
      return { side, box, cost: i * COSTS.side + COSTS.ring * hidden + COSTS.outside * (areaOf(box) - shared(box, frame)) };
    });
  });

  let best: { cost: number; ways: Way[] } = { cost: Infinity, ways: [] };
  // Tries whatever can still turn out better than the best so far. There are not many places in a room.
  function goOn(ways: Way[], cost: number): void {
    if (cost >= best.cost) return;
    if (ways.length === names.length) best = { cost, ways };
    else for (const way of names[ways.length]) goOn([...ways, way], ways.reduce((sum, { box }) => sum + COSTS.name * shared(box, way.box), cost + way.cost));
  }
  goOn([], 0);
  return new Map(spots.map(({ id }, i) => [id, best.ways[i].side]));
}
