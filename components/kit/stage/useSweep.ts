import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { useStage } from '../Stage';
import { restInSight } from './restInSight';

/** Nobody misses less than this. */
const LEAST_SWEEP_PX = 64;

interface Point {
  x: number;
  y: number;
}

interface SweepOptions {
  /** Centre of interest, in percent across the picture. */
  focusX?: number;
  /** The first and the last thing to find, in percent across the picture. */
  sight?: readonly [from: number, to: number];
  /** Sweeps across the picture once, to begin with. */
  opening?: boolean;
}

/**
 * Where a scene rests in the scroller `view`, and how it gets there by itself: across the picture to begin with, and to
 * what there is to find as soon as that is known. Returns what is to be called when somebody takes hold of it: that ends
 * the movement, and from then on it rests where it is left.
 */
export function useSweep(viewRef: RefObject<HTMLElement | null>, pictureRef: RefObject<HTMLElement | null>, { focusX = 50, sight, opening }: SweepOptions): () => void {
  const sweep = useRef<Animation>(undefined);
  const { reducedMotion } = useStage();
  const [sweeps] = useState(opening && !reducedMotion);
  const [focus] = useState(focusX / 100);
  const toFind = useRef(sight);
  const isTaken = useRef(false);

  // Runs before the first paint and on every change of size: what was in the middle stays there.
  useLayoutEffect(() => {
    const scroller = viewRef.current!, box = pictureRef.current!;
    const middle = { x: focus, y: 0.5 };
    let fresh = true, put = { x: 0, y: 0, width: 0, height: 0 };
    const spare = () => ({ x: box.offsetLeft + box.offsetWidth - scroller.clientWidth, y: box.offsetHeight - scroller.clientHeight });
    /** By itself it does not show the empty strip on its left, which is there for the edge behind the navigation. */
    const restAt = (x: number) => {
      const rest = Math.max(box.offsetLeft, x);
      return toFind.current ? inSight(rest, toFind.current, scroller, box) : rest;
    };
    const arrange = () => {
      const { x, y } = spare(), left = box.offsetLeft;
      scroller.dataset.axis = `${x > 1 ? 'x' : ''}${y > 1 ? 'y' : ''}`;
      const before = left + middle.x * box.offsetWidth - scroller.clientWidth / 2;
      scroller.scrollTo(isTaken.current ? before : restAt(before), middle.y * box.offsetHeight - scroller.clientHeight / 2);
      put = { x: scroller.scrollLeft, y: scroller.scrollTop, width: scroller.clientWidth, height: scroller.clientHeight };
      if (fresh && sweeps) sweep.current = sweepTo({ x: scroller.scrollLeft - left, y: scroller.scrollTop }, { x: x - left, y }, box);
      fresh = false;
    };
    const remember = () => {
      // Half turned, and moved by the browser. `arrange` is still to come.
      if (scroller.clientWidth !== put.width || scroller.clientHeight !== put.height) return;
      // As near as it gets in this size. Turned back, it returns to where it was.
      if (scroller.scrollLeft === put.x && scroller.scrollTop === put.y) return;
      const { x, y } = spare();
      if (x > 1) middle.x = (scroller.scrollLeft - box.offsetLeft + scroller.clientWidth / 2) / box.offsetWidth;
      if (y > 1) middle.y = (scroller.scrollTop + scroller.clientHeight / 2) / box.offsetHeight;
    };
    const sizes = new ResizeObserver(arrange);
    sizes.observe(scroller);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => {
      sizes.disconnect();
      scroller.removeEventListener('scroll', remember);
      sweep.current?.cancel();
    };
  }, [viewRef, pictureRef, focus, sweeps]);

  const [from, to] = sight ?? [];
  useEffect(() => {
    const scroller = viewRef.current!, box = pictureRef.current!, before = toFind.current;
    if (from === undefined || to === undefined || (before?.[0] === from && before[1] === to)) return;
    toFind.current = [from, to];
    const { x, y } = shiftOf(box), left = scroller.scrollLeft;
    scroller.scrollTo({ left: inSight(left, toFind.current, scroller, box) });
    const by = scroller.scrollLeft - left;
    if (!by || reducedMotion) return;
    sweep.current?.cancel();
    sweep.current = arriveFrom({ x: x + by, y }, box);
  }, [viewRef, pictureRef, from, to, reducedMotion]);

  // The movement only shifts the picture inside the scroller. Hand its position over, and the finger can go on from there.
  return useCallback(() => {
    isTaken.current = true;
    if (sweep.current?.playState !== 'running' || !viewRef.current || !pictureRef.current) return;
    const { x, y } = shiftOf(pictureRef.current);
    sweep.current.cancel();
    viewRef.current.scrollBy(-x, -y);
  }, [viewRef, pictureRef]);
}

const inSight = (rest: number, toFind: readonly [number, number], scroller: HTMLElement, picture: HTMLElement) =>
  restInSight(rest, toFind, { left: picture.offsetLeft, width: picture.offsetWidth, screen: scroller.clientWidth });

/** Sideways from the end that is further away, or down from the ceiling. */
function sweepTo(position: Point, spare: Point, picture: HTMLElement): Animation | undefined {
  const x = spare.x < LEAST_SWEEP_PX ? 0 : position.x > spare.x / 2 ? position.x : position.x - spare.x;
  const y = x || spare.y < LEAST_SWEEP_PX ? 0 : position.y;
  return x || y ? arriveFrom({ x, y }, picture, 350) : undefined;
}

/** The scroller is where it should be already. The picture glides there from somewhere else. */
const arriveFrom = ({ x, y }: Point, picture: HTMLElement, delay = 0): Animation =>
  picture.animate(
    [{ transform: `translate3d(${x}px, ${y}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
    { delay, duration: 900 + Math.hypot(x, y) * 1.4, easing: 'cubic-bezier(.5, .05, .2, 1)', fill: 'backwards' },
  );

function shiftOf(picture: HTMLElement): Point {
  const { m41, m42 } = new DOMMatrix(getComputedStyle(picture).transform);
  return { x: m41, y: m42 };
}
