// What can be told about a thing from its cut-out picture alone: how it bulges, where there is something to look at, and
// what shadow it casts.

import type { EvidenceView } from '@/types/case';

export const CELLS = 72;
const NODES = CELLS + 1;
/** Room around the shadow for its soft edge, in cells. */
const SHADOW_MARGIN = 14;

export interface Body {
  /** Width by height of the picture. */
  ratio: number;
  /** The part of the picture that is not empty, 0–1. */
  box: { left: number; top: number; right: number; bottom: number };
  /** How far it stands out, 0–1, at the nodes of the grid, row by row. */
  heights: Float32Array;
  /** How much there is to see around a node, 0–1. Nothing outside of the outline. */
  detail: Float32Array;
  opacity: Float32Array;
}

/** A place on the thing: 0–1 across and down the picture. */
export interface Spot {
  u: number;
  v: number;
  /** On the reverse of a photograph. */
  back: boolean;
  /** How large it is there, unless its place is a guess. */
  size?: { w: number; h: number };
}

/** `flat` for paper: no relief at all. */
export function readBody(picture: HTMLImageElement, flat: boolean): Body {
  const ratio = picture.naturalWidth / picture.naturalHeight || 1;
  const pixels = sample(picture);
  if (!pixels) return plain(ratio);
  const opacity = new Float32Array(NODES * NODES), light = new Float32Array(NODES * NODES);
  for (let i = 0; i < opacity.length; i += 1) {
    const [r, g, b, a] = pixels.subarray(i * 4, i * 4 + 4);
    opacity[i] = a / 255;
    light[i] = ((r * 0.3 + g * 0.59 + b * 0.11) / 255) * opacity[i];
  }
  const near = blur(light, 2), far = blur(light, 7);
  const rim = blur(opacity, 5), middle = blur(opacity, 12);
  const inside = blur(opacity, 2);
  return {
    ratio,
    box: extent(opacity),
    opacity,
    // Round at the rim, still rising towards the middle; what catches the light stands out a little more.
    heights: opacity.map((_, i) => (flat ? 0 : clamp(0.5 * step(0.4, 1, rim[i]) + 0.42 * step(0.36, 1, middle[i]) + 0.4 * (near[i] - far[i]), 0, 1))),
    detail: opacity.map((_, i) => step(0.86, 1, inside[i]) * clamp(Math.abs(light[i] - far[i]) * 3 + 0.12, 0, 1)),
  };
}

/** For a picture that is missing or cannot be read. */
export function plain(ratio: number): Body {
  const full = new Float32Array(NODES * NODES).fill(1);
  return { ratio, box: { left: 0, top: 0, right: 1, bottom: 1 }, opacity: full, heights: full.map(() => 0), detail: full.map(() => 0.5) };
}

export function heightAt({ heights }: Body, u: number, v: number): number {
  const x = clamp(u, 0, 1) * CELLS, y = clamp(v, 0, 1) * CELLS;
  return heights[Math.round(y) * NODES + Math.round(x)];
}

/** Where a cord can be tied to it: well within its outline, as near to `wanted` as possible. */
export function tieAt({ ratio, detail }: Body, wanted: { u: number; v: number }): { u: number; v: number } {
  let tie = wanted, least = Infinity;
  detail.forEach((seen, i) => {
    const u = (i % NODES) / CELLS, v = Math.floor(i / NODES) / CELLS, away = Math.hypot((u - wanted.u) * ratio, v - wanted.v);
    if (seen > 0 && away < least) [tie, least] = [{ u, v }, away];
  });
  return tie;
}

/** Words in the name of a detail that say where it is. */
const WHEREABOUTS: [RegExp, x: number, y: number][] = [
  [/[底下脚根]/, 0, 1], [/[顶上盖口头]/, 0, -1], [/左/, -1, 0], [/右/, 1, 0], [/[中心里内]/, 0, 0],
];
const REVERSE = /[背反]面|背后/;
/** For a guess: clear of the rim, so that the ring and its label stay on the thing. */
const [NEAREST, FARTHEST] = [0.2, 0.8];
const APART = 0.34;

/**
 * Where to draw the rings. Most details have been found on the picture (scripts/assets/place-details.mjs). The others go
 * where their names point to, and otherwise where there is most to see; always the same place, and never two together.
 */
export function pickSpots(body: Body, details: EvidenceView['points'], reversible: boolean): Spot[] {
  const known = details.map(({ at }): Spot | undefined => at && { u: at.x / 100, v: at.y / 100, back: false, size: { w: at.w / 100, h: at.h / 100 } });
  const taken = known.filter(spot => spot !== undefined);
  return details.map(({ label }, i) => {
    if (known[i]) return known[i];
    const back = reversible && REVERSE.test(label);
    const [, dx, dy] = WHEREABOUTS.find(([words]) => words.test(label)) ?? [null, 0, 0];
    const wanted = { u: 0.5 + dx * 0.22, v: 0.5 + dy * 0.22 };
    let best: Spot = { ...wanted, back }, bestScore = -Infinity;
    for (let y = 0; y < NODES; y += 3) {
      for (let x = 0; x < NODES; x += 3) {
        const spot = { u: x / CELLS, v: y / CELLS, back };
        if (Math.min(spot.u, spot.v) < NEAREST || Math.max(spot.u, spot.v) > FARTHEST) continue;
        const interest = back ? body.opacity[y * NODES + x] : body.detail[y * NODES + x];
        if (interest <= 0) continue;
        const crowd = taken.filter(other => other.back === back).reduce((sum, other) => sum + Math.max(0, APART - distance(other, spot)), 0);
        const score = interest - distance(spot, wanted) * (dx || dy || back ? 2.4 : 0.35) - crowd * 12;
        if (score > bestScore) [best, bestScore] = [spot, score];
      }
    }
    taken.push(best);
    return best;
  });
}

const distance = (a: { u: number; v: number }, b: { u: number; v: number }) => Math.hypot(a.u - b.u, a.v - b.v);

/** Its shadow, to be stretched over `spread` times the size of the picture. */
export function paintShadow(canvas: HTMLCanvasElement, { opacity }: Body): void {
  const size = NODES + SHADOW_MARGIN * 2;
  const dark = new Float32Array(size * size);
  for (let y = 0; y < NODES; y += 1) dark.set(opacity.subarray(y * NODES, (y + 1) * NODES), (y + SHADOW_MARGIN) * size + SHADOW_MARGIN);
  const soft = blur(dark, 4, size);
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  const image = context.createImageData(size, size);
  soft.forEach((value, i) => image.data.set([5, 3, 2, value * 255], i * 4));
  context.putImageData(image, 0, 0);
}
export const SHADOW_SPREAD = (NODES + SHADOW_MARGIN * 2) / NODES;

// ───────────────────────── pixels ─────────────────────────

function sample(picture: HTMLImageElement): Uint8ClampedArray | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = NODES;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  try {
    context.drawImage(picture, 0, 0, NODES, NODES);
    return context.getImageData(0, 0, NODES, NODES).data;
  } catch {
    return null; // some browsers will not read back a vector picture
  }
}

/** Three passes of a box, both ways: close enough to a bell curve. */
function blur(source: Float32Array, radius: number, size = NODES): Float32Array {
  let from = source;
  for (let pass = 0; pass < 6; pass += 1) {
    const to = new Float32Array(from.length), [along, across] = pass % 2 ? [size, 1] : [1, size];
    for (let line = 0; line < size; line += 1) {
      for (let i = 0; i < size; i += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) sum += i + k >= 0 && i + k < size ? from[line * across + (i + k) * along] : 0;
        to[line * across + i * along] = sum / (radius * 2 + 1);
      }
    }
    from = to;
  }
  return from;
}

/** Threads and other fine ends count as well. */
const SEEN = 0.08;

function extent(opacity: Float32Array): Body['box'] {
  const box = { left: 1, top: 1, right: 0, bottom: 0 };
  opacity.forEach((value, i) => {
    if (value < SEEN) return;
    const u = (i % NODES) / CELLS, v = Math.floor(i / NODES) / CELLS;
    box.left = Math.min(box.left, u);
    box.right = Math.max(box.right, u);
    box.top = Math.min(box.top, v);
    box.bottom = Math.max(box.bottom, v);
  });
  return box.right > box.left && box.bottom > box.top ? box : { left: 0, top: 0, right: 1, bottom: 1 };
}

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Smooth from 0 at `from` to 1 at `to`. */
function step(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
