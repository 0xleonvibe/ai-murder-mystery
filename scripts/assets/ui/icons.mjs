// Small icons, drawn as cuts of a burin: every stroke goes in as a point, swells, and is lifted out again. Written to
// components/kit/icons.json as path data on a 24 px grid.
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, clamp, lerp } from './lib.mjs';

const f = v => +v.toFixed(1);

/** `count` points at equal distances along a polyline. */
function resample(points, count) {
  const length = points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0), step = length / count;
  const out = [points[0]];
  let left = step;
  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    let d = Math.hypot(bx - ax, by - ay);
    while (d >= left) {
      ax += ((bx - ax) * left) / d;
      ay += ((by - ay) * left) / d;
      out.push([ax, ay]);
      d = Math.hypot(bx - ax, by - ay);
      left = step;
    }
    left -= d;
  }
  if (out.length <= count) out.push(points.at(-1));
  return out;
}

/**
 * One cut: `width` at its fullest, thinned to `start` and `end` (fractions of it) over the first and last part. Its
 * outline runs clockwise like every other shape here, or two that overlap would leave a hole.
 */
function cut(points, width = 2.1, { start = 0.16, end = 0.42, swell = 0.42 } = {}) {
  const line = resample(points, points.length > 2 ? 18 : 9), n = line.length - 1, left = [], right = [];
  line.forEach(([x, y], i) => {
    const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(n, i + 1)], d = Math.hypot(bx - ax, by - ay) || 1, t = i / n;
    const full = t < swell ? lerp(start, 1, Math.sin((t / swell) * Math.PI / 2)) : lerp(1, end, ((t - swell) / (1 - swell)) ** 2.2);
    const nx = (-(by - ay) / d) * full * width / 2, ny = ((bx - ax) / d) * full * width / 2;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return `M${[...right, ...left.reverse()].map(p => p.map(f).join(' ')).join('L')}Z`;
}

const curve = (a, b, c, d) => Array.from({ length: 41 }, (_, i) => {
  const t = i / 40, u = 1 - t;
  return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]);
});
const arc = (cx, cy, rx, ry, from, to) => Array.from({ length: 61 }, (_, i) => {
  const a = ((from + ((to - from) * i) / 60) * Math.PI) / 180;
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});
/** A closed ring, heavier towards the lower right, the way it would be cut in two passes. */
function ring(cx, cy, r, width) {
  const edge = side => Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2, w = width * clamp(0.72 + 0.34 * Math.cos(a - Math.PI / 4), 0, 1.1);
    return `${f(cx + Math.cos(a) * (r + (side * w) / 2))} ${f(cy + Math.sin(a) * (r + (side * w) / 2))}`;
  });
  return `M${edge(1).join('L')}ZM${edge(-1).reverse().join('L')}Z`;
}

const ICONS = {
  // 提灯: bail, cap, glass with a flame in it, foot
  lamp: [
    cut(arc(12, 7.2, 4.6, 5.2, 188, 352), 1.6, { start: 0.3 }), cut([[6.2, 8], [17.8, 8]], 2.5, { end: 0.7 }),
    cut([[8.6, 9.6], [7.1, 17.6]], 1.9), cut([[15.4, 9.6], [16.9, 17.6]], 1.9), cut([[5.4, 19.6], [18.6, 19.6]], 3, { end: 0.7 }),
    'M12 9.9C13.5 11.9 14.2 13 14.2 14.4A2.2 2.2 0 0 1 9.8 14.4C9.8 13 10.5 11.9 12 9.9Z',
  ],
  lens: [ring(10, 10, 6.2, 2.1), cut([[14.4, 14.4], [21.4, 21.4]], 3.8, { start: 0.42, end: 0.66, swell: 0.6 }), cut(arc(10, 10, 3.5, 3.5, 180, 268), 1.2)],
  pencil: [
    cut([[18.4, 2.8], [6.2, 15]], 2.1, { start: 0.6 }), cut([[21.4, 5.8], [9.2, 18]], 2.1, { start: 0.6 }), cut([[17.4, 1.9], [22.2, 6.7]], 2.6, { start: 0.6, end: 0.6 }),
    cut([[6.4, 14.4], [2.4, 21.8]], 1.7, { start: 0.7, end: 0.4 }), cut([[9.6, 17.6], [2.4, 21.8]], 1.7, { start: 0.7, end: 0.4 }), 'M2 22.2L3.4 19L5.2 20.8Z',
  ],
  // a seal seen from the side: the knob to hold it by, its body, the line it prints
  seal: [
    cut(curve([10.2, 11.4], [10.6, 8.2], [7.9, 7.6], [8.2, 5.2]), 2), cut(curve([8.2, 5.2], [8.6, 1.6], [15.4, 1.6], [15.8, 5.2]), 2.1, { start: 0.6, end: 0.6 }),
    cut(curve([15.8, 5.2], [16.1, 7.6], [13.4, 8.2], [13.8, 11.4]), 2, { start: 0.5, end: 0.3 }), 'M5.6 11.6L18.6 11.2L18.8 16.6L5.3 16.8Z', cut([[4, 20.4], [20.2, 20.4]], 2.2),
  ],
  back: [cut([[21.6, 12], [5, 12]], 2.7, { start: 0.1, end: 0.8 }), cut([[3, 12.1], [11.4, 4.6]], 3, { start: 0.5, end: 0.12, swell: 0.3 }), cut([[3, 11.9], [11.4, 19.4]], 3, { start: 0.5, end: 0.12, swell: 0.3 })],
  next: [cut([[2.4, 12], [19, 12]], 2.7, { start: 0.1, end: 0.8 }), cut([[21, 12.1], [12.6, 4.6]], 3, { start: 0.5, end: 0.12, swell: 0.3 }), cut([[21, 11.9], [12.6, 19.4]], 3, { start: 0.5, end: 0.12, swell: 0.3 })],
  // an old padlock, its keyhole left standing
  lock: [cut([[7.4, 11], ...arc(12, 7.6, 4.6, 5, 180, 360), [16.6, 11]], 2.3, { start: 0.6, end: 0.6 }), 'M4.6 10.6L19.6 10.4L18.9 20.9L5.2 21.1ZM12 12.7A1.75 1.75 0 0 0 11 15.9L10.5 18.7H13.5L13 15.9A1.75 1.75 0 0 0 12 12.7Z'],
  close: [cut([[4, 3.8], [20.4, 20.4]], 3.1, { start: 0.2, end: 0.3, swell: 0.5 }), cut([[20.2, 4], [3.8, 20.2]], 2.5, { start: 0.2, end: 0.3, swell: 0.5 })],
  check: [cut([[3, 12.4], [9.4, 19.4]], 3.1, { start: 0.3, end: 0.9, swell: 0.7 }), cut([[8.8, 19.9], [21.6, 4]], 2.9, { start: 0.8, end: 0.1, swell: 0.12 })],
  share: [
    cut([[12, 15.6], [12, 3.6]], 2.3, { start: 0.2, end: 0.9 }), cut([[12, 1.8], [6.8, 7.8]], 2.6, { start: 0.5, end: 0.12, swell: 0.3 }), cut([[12, 1.8], [17.2, 7.8]], 2.6, { start: 0.5, end: 0.12, swell: 0.3 }),
    cut([[4.6, 10.6], [4.6, 21]], 2.1), cut([[19.4, 10.6], [19.4, 21]], 2.1), cut([[3.8, 20.8], [20.4, 20.8]], 2.5, { start: 0.6, end: 0.7 }),
  ],
};

export async function icons() {
  const file = path.join(ROOT, 'components/kit/icons.json'), json = `${JSON.stringify(Object.fromEntries(Object.entries(ICONS).map(([name, parts]) => [name, parts.join('')])), null, 1)}\n`;
  fs.writeFileSync(file, json);
  console.log(`components/kit/icons.json ${(json.length / 1024).toFixed(1)} KB`);
}
