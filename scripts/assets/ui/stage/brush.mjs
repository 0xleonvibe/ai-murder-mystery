// Gives drawn shapes the broken, directional patches of the painted art: each pixel takes the calmest of four
// neighbouring patches (Kuwahara), then a little of the bristle is put back.
import { perlin } from '../lib.mjs';

/** `planes` = three Float32Arrays of w × h. Returns new planes. */
export function painted(planes, w, h, { radius = 4, seed = 1, bristle = 0.05 } = {}) {
  const integral = src => {
    const sum = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += src(y * w + x);
        sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
      }
    }
    return (x0, y0, x1, y1) => sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
  };
  const light = i => 0.3 * planes[0][i] + 0.59 * planes[1][i] + 0.11 * planes[2][i];
  const sums = planes.map(p => integral(i => p[i])), mean = integral(light), square = integral(i => light(i) ** 2);
  const out = planes.map(() => new Float32Array(w * h)), noise = perlin(seed), bend = perlin(seed + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = Infinity, box = null;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x0 = Math.max(0, sx < 0 ? x - radius : x), x1 = Math.min(w, (sx < 0 ? x : x + radius) + 1);
      const y0 = Math.max(0, sy < 0 ? y - radius : y), y1 = Math.min(h, (sy < 0 ? y : y + radius) + 1);
      const area = (x1 - x0) * (y1 - y0), m = mean(x0, y0, x1, y1) / area, spread = square(x0, y0, x1, y1) / area - m * m;
      if (spread < best) { best = spread; box = [x0, y0, x1, y1, area]; }
    }
    const angle = bend(x / 160, y / 160) * 2.4, along = x * Math.cos(angle) + y * Math.sin(angle), across = y * Math.cos(angle) - x * Math.sin(angle);
    const stroke = 1 + noise(along / 34, across / 2.6) * bristle;
    for (let c = 0; c < 3; c++) out[c][y * w + x] = (sums[c](box[0], box[1], box[2], box[3]) / box[4]) * stroke;
  }
  return out;
}
