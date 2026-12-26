// Draws a cord between two points: a picture of a cord, cut into slices and bent along a curve.
import type { ThemeKey } from '@/types/case';

export interface Point {
  x: number;
  y: number;
}

export interface CordEnd extends Point {
  /** `pin`: wound round its head. `hole`: goes down into it. */
  into: 'pin' | 'hole' | 'nothing';
}

/** The two control points of a cubic curve: which way the cord leaves either end, and how far. */
export type Bends = readonly [Point, Point];

/** The pictures: css px, drawn at three times that size. The cord runs along the middle of its own, 6 px thick. */
const STRIP = { height: 16, thickness: 6, density: 3 }, LOOP = 44;
const THICKNESS = 5.4;
/** The head of a <Pin>. It stays free, the loop lies round it. */
const PIN_RADIUS = 8.5;
/** How far its shadow falls: next to what it is tied to, and more where it hangs free. */
const NEAR = { x: 1.6, y: 3 }, FREE = { x: 5, y: 12 };
/** Its soft edge: strokes of these widths, which run into each other when the small picture they are drawn on is scaled up. */
const SOFT = [3.5, 6.5, 9.5, 13, 17], SOFT_COLOUR = 'rgba(8, 4, 2, .092)', SOFT_EDGE = 17 / 2;

export interface CordArt {
  strip: HTMLCanvasElement;
  loop: HTMLImageElement;
}

const arts = new Map<ThemeKey, CordArt | null>();
const RETRY_MS = 5000;

/** Null until the pictures have been loaded. */
export function cordArt(theme: ThemeKey): CordArt | null {
  if (!arts.has(theme)) {
    arts.set(theme, null);
    void loadArt(theme).then(art => arts.set(theme, art), () => setTimeout(() => arts.delete(theme), RETRY_MS));
  }
  return arts.get(theme) ?? null;
}

async function loadArt(theme: ThemeKey): Promise<CordArt> {
  const [cord, loop] = await Promise.all(['cord', 'loop'].map(async name => {
    const picture = new Image();
    picture.src = `/ui/${theme}/${name}.webp`;
    await picture.decode();
    return picture;
  }));
  // Twice in a row, so that a slice may run across the seam.
  const strip = document.createElement('canvas');
  strip.width = cord.naturalWidth * 2;
  strip.height = cord.naturalHeight;
  const context = strip.getContext('2d');
  context?.drawImage(cord, 0, 0);
  context?.drawImage(cord, cord.naturalWidth, 0);
  return { strip, loop };
}

const between = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function straight(from: Point, to: Point): Bends {
  return [between(from, to, 1 / 3), between(from, to, 2 / 3)];
}

/** Where a loose cord comes to rest. */
export function atRest(from: CordEnd, to: CordEnd): Bends {
  const across = Math.abs(to.x - from.x), down = Math.abs(to.y - from.y);
  if (from.into === 'hole' || to.into === 'hole') {
    // The tag hangs on it: into the eyelet it comes from above, clear of what is written below, and it stands or hangs
    // straight at the other end.
    const [low, high] = from.y > to.y ? [from, to] : [to, from];
    const atLow = { x: low.x, y: low.y - down * 0.55 };
    const atHigh = high.into === 'hole' ? { x: high.x + (low.x - high.x) * 0.62, y: high.y - Math.min(44, across * 0.12) } : { x: high.x, y: high.y + down * 0.55 };
    return low === from ? [atLow, atHigh] : [atHigh, atLow];
  }
  const length = Math.hypot(across, down), sag = Math.sqrt((3 * length * (14 + length * 0.07)) / 8);
  // Almost straight down there is nothing to sag from: it only bellies a little to the side.
  const level = Math.min(1, across / (length * 0.6 + 1));
  const lowest = { x: (from.x + to.x) / 2 + (1 - level) * sag * 0.7, y: (from.y + to.y) / 2 + 2 * sag * level };
  return [between(from, lowest, 2 / 3), between(to, lowest, 2 / 3)];
}

/** A slice of the cord: it ends here, and starts where the one before it ends. */
interface Slice extends Point {
  angle: number;
  length: number;
  /** Where it was cut from. */
  from: number;
}

/** A slice is as long as the bend allows, in px and radians: they are what drawing a cord costs. */
const LONGEST = 9, SHORTEST = 2.5, STRAIGHT = 0.13;

/** The course of a cord. */
export interface Lay {
  slices: Slice[];
  ends: readonly [CordEnd, CordEnd];
  /** The curve of its middle: from, two control points, to. */
  curve: readonly [Point, Point, Point, Point];
  /** The room it takes with its loops and its shadow. */
  left: number;
  top: number;
  width: number;
  height: number;
}

export function layCord(from: CordEnd, [p, q]: Bends, to: CordEnd): Lay {
  /** Under the edge of the pin's head, on top of the loop round it. */
  const leaves = (end: CordEnd, towards: Point): Point => {
    const distance = Math.hypot(towards.x - end.x, towards.y - end.y) || 1;
    return end.into === 'pin' ? between(end, towards, (PIN_RADIUS - 1) / distance) : end;
  };
  const a = leaves(from, p), b = leaves(to, q), slices: Slice[] = [];
  const rough = Math.hypot(p.x - a.x, p.y - a.y) + Math.hypot(q.x - p.x, q.y - p.y) + Math.hypot(b.x - q.x, b.y - q.y), parts = Math.ceil(rough / 2);
  const mix = (t: number, k: 'x' | 'y') => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * p[k] + 3 * (1 - t) * t * t * q[k] + t ** 3 * b[k];
  let last = a, start = a, heading: number | null = null, length = 0, travelled = 0;
  for (let i = 1; i <= parts; i++) {
    const next = { x: mix(i / parts, 'x'), y: mix(i / parts, 'y') }, direction = Math.atan2(next.y - last.y, next.x - last.x);
    heading ??= direction;
    length += Math.hypot(next.x - last.x, next.y - last.y);
    last = next;
    const bent = Math.abs(Math.atan2(Math.sin(direction - heading), Math.cos(direction - heading)));
    if (length < LONGEST && (length < SHORTEST || bent < STRAIGHT) && i < parts) continue;
    slices.push({ ...next, angle: Math.atan2(next.y - start.y, next.x - start.x), length, from: travelled });
    travelled += length;
    [start, heading, length] = [next, direction, 0];
  }

  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  const reach = ({ x, y }: Point, by: number) => {
    left = Math.min(left, x - by);
    top = Math.min(top, y - by);
    right = Math.max(right, x + by);
    bottom = Math.max(bottom, y + by);
  };
  for (const point of [a, ...slices]) reach(point, THICKNESS);
  right += FREE.x + SOFT_EDGE - THICKNESS;
  bottom += FREE.y + SOFT_EDGE - THICKNESS;
  for (const end of [from, to]) reach(end, end.into === 'pin' ? LOOP / 2 : THICKNESS);
  left = Math.floor(left);
  top = Math.floor(top);
  return { slices, ends: [from, to], curve: [a, p, q, b], left, top, width: Math.ceil(right) - left, height: Math.ceil(bottom) - top };
}

// Both are for a canvas whose context is scaled and moved, so that everything here is in the same css px as the cord.

/** The middle of the cord, moved aside: by `from` at its ends and by `middle` in between. */
function stroke(context: CanvasRenderingContext2D, [a, p, q, b]: Lay['curve'], from: Point, middle: Point, width: number, colour: string): void {
  context.beginPath();
  context.moveTo(a.x + from.x, a.y + from.y);
  context.bezierCurveTo(p.x + middle.x, p.y + middle.y, q.x + middle.x, q.y + middle.y, b.x + from.x, b.y + from.y);
  context.lineCap = 'round';
  context.lineWidth = width;
  context.strokeStyle = colour;
  context.stroke();
}

/** Nothing may cover the head of a pin. */
function clearPins(context: CanvasRenderingContext2D, ends: Lay['ends']): void {
  context.globalCompositeOperation = 'destination-out';
  context.fillStyle = '#000';
  for (const end of ends) {
    if (end.into !== 'pin') continue;
    context.beginPath();
    context.arc(end.x, end.y, PIN_RADIUS, 0, Math.PI * 2);
    context.fill();
  }
  context.globalCompositeOperation = 'source-over';
}

/** What the cord casts on the page. The loops bring their own. */
export function drawShadow(context: CanvasRenderingContext2D, { ends, curve }: Lay): void {
  for (const width of SOFT) stroke(context, curve, NEAR, FREE, width, SOFT_COLOUR);
  clearPins(context, ends);
}

export function drawCord(context: CanvasRenderingContext2D, { strip, loop }: CordArt, { slices, ends, curve }: Lay): void {
  const base = context.getTransform(), density = base.a;
  const scale = THICKNESS / STRIP.thickness, height = STRIP.height * scale, detail = STRIP.density / scale;
  for (const { x, y, angle, length, from } of slices) {
    const cos = Math.cos(angle) * density, sin = Math.sin(angle) * density, long = length + 0.7; // overlaps the next one, or a bend would show gaps
    context.setTransform(cos, sin, -sin, cos, x * density + base.e, y * density + base.f);
    context.drawImage(strip, (from * detail) % (strip.width / 2), 0, long * detail, strip.height, -length, -height / 2, long, height);
  }
  context.setTransform(base);

  const along = (by: number, width: number, colour: string) => {
    const aside = { x: by * 0.6, y: by * 0.8 };
    stroke(context, curve, aside, aside, width, colour);
  };
  // The lamp stands at the upper left: that side of the round is lit, the other turns away from it.
  context.globalCompositeOperation = 'source-atop';
  along(2.1, 2.6, 'rgba(24, 4, 2, .3)');
  along(2.8, 1.5, 'rgba(24, 4, 2, .4)');
  along(-1.5, 1.6, 'rgba(255, 206, 160, .17)');
  for (const end of ends) {
    if (end.into !== 'hole') continue;
    const dark = context.createRadialGradient(end.x, end.y, 1.5, end.x, end.y, 9);
    dark.addColorStop(0, 'rgba(10, 5, 3, .95)');
    dark.addColorStop(1, 'rgba(10, 5, 3, 0)');
    context.fillStyle = dark;
    context.fillRect(end.x - 9, end.y - 9, 18, 18);
  }

  // The loops lie underneath, so they are drawn last.
  context.globalCompositeOperation = 'destination-over';
  for (const end of ends) if (end.into === 'pin') context.drawImage(loop, end.x - LOOP / 2, end.y - LOOP / 2, LOOP, LOOP);
  clearPins(context, ends);
}
