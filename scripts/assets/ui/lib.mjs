// Noise, blurs and raster helpers shared by the material generators. Everything is seeded: the same source always
// gives the same bytes, so a rebuild only touches files whose recipe changed.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export { sharp };

export const ROOT = path.resolve(import.meta.dirname, '../../..');
const OUT = path.join(ROOT, 'public/ui');

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic 2D gradient noise, roughly -1..1. `px` and `py` are the periods in cells (at most 256). */
export function perlin(seed) {
  const random = rng(seed);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (random() * (i + 1)) | 0;
    [order[i], order[j]] = [order[j], order[i]];
  }
  const P = new Uint8Array(512);
  for (let i = 0; i < 512; i++) P[i] = order[i & 255];
  const G = Array.from({ length: 256 }, () => {
    const a = random() * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const wrap = (a, n) => ((a % n) + n) % n;
  return (x, y, px = 256, py = 256) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = wrap(xi, px) & 255, x1 = wrap(xi + 1, px) & 255, y0 = wrap(yi, py) & 255, y1 = wrap(yi + 1, py) & 255;
    const dot = (ix, iy, dx, dy) => {
      const v = G[P[P[ix] + iy]];
      return v[0] * dx + v[1] * dy;
    };
    const u = fade(xf), v = fade(yf);
    return 1.42 * lerp(lerp(dot(x0, y0, xf, yf), dot(x1, y0, xf - 1, yf), u), lerp(dot(x0, y1, xf, yf - 1), dot(x1, y1, xf - 1, yf - 1), u), v);
  };
}

/** Fractal noise over a unit-periodic domain: u, v in 0..1; fx, fy = cells of the first octave. */
export function fbm(noise, u, v, fx, fy, octaves = 4, gain = 0.5) {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const k = 1 << o;
    sum += amp * noise(u * fx * k, v * fy * k, fx * k, fy * k);
    total += amp;
    amp *= gain;
  }
  return sum / total;
}

/** Two box-blur passes per axis, close to a gaussian. `ry` = 0 blurs along x only. */
export function blur(src, w, h, rx, { ry = rx, wrap = false, passes = 2 } = {}) {
  const pass = (from, radius, alongX) => {
    const R = Math.round(radius);
    if (R < 1) return from;
    const out = new Float32Array(from.length), length = alongX ? w : h, lines = alongX ? h : w, div = 2 * R + 1;
    for (let j = 0; j < lines; j++) {
      const at = i => {
        const k = wrap ? ((i % length) + length) % length : clamp(i, 0, length - 1);
        return alongX ? from[j * w + k] : from[k * w + j];
      };
      let sum = 0;
      for (let i = -R; i <= R; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        if (alongX) out[j * w + i] = sum / div;
        else out[i * w + j] = sum / div;
        sum += at(i + R + 1) - at(i - R);
      }
    }
    return out;
  };
  let out = src;
  for (let k = 0; k < passes; k++) out = pass(pass(out, rx, true), ry, false);
  return out;
}

/** Uniform white noise. */
export function grain(w, h, random) {
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = random();
  return out;
}

/** Adds a soft dot. The stronger of the two values wins, so that overlapping strokes do not add up. */
export function dab(buf, w, h, x, y, radius, value, { wrap = false, soft = 0.5 } = {}) {
  const reach = Math.ceil(radius + soft + 1);
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    let X = Math.round(x) + i, Y = Math.round(y) + j;
    const a = smooth(radius + soft, radius - soft, Math.hypot(X - x, Y - y));
    if (a <= 0) continue;
    if (wrap) {
      X = ((X % w) + w) % w;
      Y = ((Y % h) + h) % h;
    } else if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const k = Y * w + X;
    if (Math.abs(value * a) > Math.abs(buf[k])) buf[k] = value * a;
  }
}

/** A loose curved fibre, fading at both ends. */
export function fibre(buf, w, h, random, { length, radius, value, x = random() * w, y = random() * h, angle = random() * Math.PI * 2, curl = 0.09, wrap = true }) {
  const bend = (random() - 0.5) * curl;
  let a = angle;
  for (let i = 0; i < length; i++) {
    dab(buf, w, h, x, y, radius, value * Math.sin((Math.PI * (i + 1)) / (length + 1)), { wrap });
    x += Math.cos(a);
    y += Math.sin(a);
    a += bend + (random() - 0.5) * curl * 1.3;
  }
}

async function write(name, image) {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const bytes = await image.toBuffer();
  if (!fs.existsSync(file) || !fs.readFileSync(file).equals(bytes)) fs.writeFileSync(file, bytes);
  console.log(`${name.padEnd(34)} ${(bytes.length / 1024).toFixed(1).padStart(6)} KB`);
}

/** `pixel(x, y)` returns [r, g, b] in 0..255. */
export async function saveRGB(name, w, h, pixel, options = { quality: 80 }) {
  const raw = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = pixel(x, y), k = (y * w + x) * 3;
    raw[k] = clamp(c[0], 0, 255);
    raw[k + 1] = clamp(c[1], 0, 255);
    raw[k + 2] = clamp(c[2], 0, 255);
  }
  await write(name, sharp(raw, { raw: { width: w, height: h, channels: 3 } }).webp({ effort: 6, ...options }));
}

/** `pixel(x, y)` returns [r, g, b, a] with a in 0..1. `scale` shrinks the finished picture, which smooths its edges. */
export async function saveRGBA(name, w, h, pixel, { scale = 1, ...options } = {}) {
  const raw = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = pixel(x, y), k = (y * w + x) * 4;
    raw[k] = clamp(c[0], 0, 255);
    raw[k + 1] = clamp(c[1], 0, 255);
    raw[k + 2] = clamp(c[2], 0, 255);
    raw[k + 3] = clamp(c[3]) * 255;
  }
  let image = sharp(raw, { raw: { width: w, height: h, channels: 4 } });
  if (scale !== 1) image = image.resize(Math.round(w * scale), Math.round(h * scale), { kernel: 'lanczos3' });
  await write(name, image.webp({ quality: 82, alphaQuality: 90, effort: 6, ...options }));
}

/** Black with an alpha channel: masks and shadows. */
export const saveAlpha = (name, w, h, alpha, options = {}) => saveRGBA(name, w, h, (x, y) => [0, 0, 0, alpha(x, y)], { quality: 20, alphaQuality: 88, ...options });

/** Coverage (0..1) of an svg drawing. */
export async function rasterAlpha(svg, w, h) {
  const data = await sharp(Buffer.from(svg)).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255;
  return out;
}
