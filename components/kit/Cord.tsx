'use client';

import { useEffect, useRef, type RefObject } from 'react';

import { atRest, cordArt, drawCord, drawShadow, layCord, straight, type CordEnd, type Lay, type Point } from './drawCord';
import { spring, type Spring } from './spring';
import { useStage } from './Stage';
import { useTheme } from './theme';

interface CordProps {
  /** Tied to the middle of these two elements: wound round a <Pin>, or down into the eyelet of a tag. */
  from: RefObject<HTMLElement | null>;
  to: RefObject<HTMLElement | null>;
  /** Pulled straight. */
  taut?: boolean;
}

/** Frames without any change before it only looks now and then. */
const SETTLED = 30, IDLE_MS = 120;

/** Raster px per css px: at rest, on the move where nobody can tell, and for the shadow, which has no edges to be sharp. */
const SHARP = 2, HASTY = 1, SOFT = 0.5;
/** It is on the move as long as it swings out further than this, in px. */
const CALM = 5;

const LOOSE: Spring = { stiffness: 90, damping: 7 }, TAUT: Spring = { stiffness: 2400, damping: 15 };

/** One of the two bends in the curve. It hangs on a spring from where it wants to be. */
interface Bend extends Point {
  vx: number;
  vy: number;
}

const unmoved = ({ x, y }: Point): Bend => ({ x, y, vx: 0, vy: 0 });

function swing(bend: Bend, rest: Point, pull: Spring, elapsed: number): Bend {
  const [x, vx] = spring(bend.x, bend.vx, rest.x, pull, elapsed), [y, vy] = spring(bend.y, bend.vy, rest.y, pull, elapsed);
  return { x, y, vx, vy };
}

/** How far it is going to swing out from there, in px. */
function amplitude({ x, y, vx, vy }: Bend, rest: Point, { stiffness }: Spring): number {
  return Math.hypot(x - rest.x, y - rest.y, Math.hypot(vx, vy) / Math.sqrt(stiffness));
}

function endAt(element: HTMLElement, within: DOMRect): CordEnd {
  const { left, top, width, height } = element.getBoundingClientRect(), { classList } = element;
  return { x: left + width / 2 - within.left, y: top + height / 2 - within.top, into: classList.contains('pin') ? 'pin' : classList.contains('eyelet') ? 'hole' : 'nothing' };
}

/** Lays an empty canvas where the cord is. Its context then works in the same css px. */
function spread(canvas: HTMLCanvasElement, { left, top, width, height }: Lay, density: number): CanvasRenderingContext2D | null {
  const context = canvas.getContext('2d'), [w, h] = [width, height].map(px => Math.ceil(px / 64) * 64);
  // Only now and then: every change of size takes new memory.
  if (canvas.width !== w * density || canvas.height !== h * density) [canvas.width, canvas.height] = [w * density, h * density];
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${left}px, ${top}px)` });
  context?.setTransform(1, 0, 0, 1, 0, 0);
  context?.clearRect(0, 0, canvas.width, canvas.height);
  context?.setTransform(density, 0, 0, density, -left * density, -top * density);
  return context;
}

/**
 * A cord between two elements. Place it after both of them, in any ancestor that is not turned; in a list every item
 * can bring its own. It follows wherever they go, sags by its own weight and swings when it is moved.
 */
export function Cord({ from, to, taut = false }: CordProps) {
  const cordRef = useRef<HTMLCanvasElement>(null), shadowRef = useRef<HTMLCanvasElement>(null);
  const { reducedMotion } = useStage();
  const theme = useTheme();

  useEffect(() => {
    const cord = cordRef.current, shadow = shadowRef.current;
    if (!cord || !shadow) return;
    const pull = taut ? TAUT : LOOSE, sharp = window.devicePixelRatio > 1 ? SHARP : HASTY;
    let bends: Bend[] | null = null, drawn: Point[] = [], density = 0, still = 0, last = performance.now();
    let frame = 0, timer: ReturnType<typeof setTimeout> | undefined;

    const tick = () => {
      const now = performance.now(), elapsed = Math.min(0.25, (now - last) / 1000);
      last = now;
      const art = cordArt(theme), within = cord.offsetParent?.getBoundingClientRect();
      if (art && from.current && to.current && within) {
        const a = endAt(from.current, within), b = endAt(to.current, within), rest = taut ? straight(a, b) : atRest(a, b);
        // A new cord starts out straight and drops into its bend.
        bends = reducedMotion ? rest.map(unmoved) : (bends ?? straight(a, b).map(unmoved)).map((bend, i) => swing(bend, rest[i], pull, elapsed));
        const [p, q] = bends, pose = [a, p, q, b];
        const wanted = bends.some((bend, i) => amplitude(bend, rest[i], pull) > CALM) ? HASTY : sharp;
        if (wanted !== density || pose.some(({ x, y }, i) => Math.hypot(x - drawn[i].x, y - drawn[i].y) > 0.1)) {
          const lay = layCord(a, [p, q], b), above = spread(cord, lay, wanted), below = spread(shadow, lay, SOFT);
          if (above) drawCord(above, art, lay);
          if (below) drawShadow(below, lay);
          drawn = pose;
          density = wanted;
          still = 0;
        } else still++;
      }
      if (still < SETTLED) frame = requestAnimationFrame(tick);
      else timer = setTimeout(tick, IDLE_MS);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [from, to, taut, theme, reducedMotion]);

  return (
    <>
      <canvas ref={shadowRef} aria-hidden className="cord" />
      <canvas ref={cordRef} aria-hidden className="cord" />
    </>
  );
}
