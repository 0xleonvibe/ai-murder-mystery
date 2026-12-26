// Cords and threads. Each is modelled as strands laid (or braided) round a core and then sampled along a path, so the
// twist follows every bend. Everything is in css px here; DENSITY × SUPER raster px are drawn per css px and scaled down.
import { blur, clamp, lerp, mix, perlin, rng, saveRGBA, smooth } from './lib.mjs';

const DENSITY = 3, SUPER = 3, K = DENSITY * SUPER;
/** The dark a cord comes out of. */
const HOLE = [12, 6, 4];

/**
 * lay: css px of cord per full turn, in cord widths. groove: how dark it gets between strands. fibre: visible yarn.
 * fuzz: loose hairs per css px of length. uneven: change of thickness along the way.
 */
const CORDS = {
  tutorial: { strands: 3, lay: 3.3, dark: [66, 18, 10], light: [208, 104, 74], groove: 0.72, fibre: 0.24, sheen: 0.05, fuzz: 0.42, hair: [198, 110, 84], uneven: 0.05 }, // brick red cotton
  storm: { strands: 2, lay: 1.7, dark: [30, 5, 6], light: [190, 58, 42], groove: 0.80, fibre: 0.3, sheen: 0, fuzz: 2.6, hair: [178, 66, 50], uneven: 0.1 }, // dark red wool
  tang: { braid: true, lay: 1.5, dark: [92, 12, 4], light: [224, 74, 36], groove: 0.66, fibre: 0.12, sheen: 0.42, fuzz: 0.02, hair: [226, 96, 60], uneven: 0.015 }, // vermilion silk braid
  shanghai: { strands: 3, lay: 2.9, dark: [36, 4, 4], light: [166, 40, 32], groove: 0.78, fibre: 0.2, sheen: 0.1, fuzz: 0.22, hair: [150, 56, 48], uneven: 0.03 }, // hard cotton, deep red
};
const thread = (dark, light, more = {}) => ({ strands: 2, lay: 2.6, dark, light, groove: 0.6, fibre: 0.16, sheen: 0.08, fuzz: 0.1, hair: light, uneven: 0.03, ...more });
const THREADS = {
  tutorial: thread([112, 106, 94], [246, 240, 224]),
  storm: thread([44, 50, 58], [154, 163, 174], { sheen: 0.42, fibre: 0.1 }),
  tang: thread([38, 22, 12], [126, 84, 50]),
  shanghai: thread([10, 10, 10], [84, 82, 76], { sheen: 0.18 }),
};

/** Premultiplied RGBA in floats. */
class Raster {
  constructor(width, height, seamless = false) {
    this.w = Math.round(width * K);
    this.h = Math.round(height * K);
    this.seamless = seamless;
    this.data = new Float32Array(this.w * this.h * 4);
  }
  /** x, y in raster px. */
  over(x, y, colour, alpha) {
    let X = Math.floor(x);
    const Y = Math.floor(y);
    if (this.seamless) X = ((X % this.w) + this.w) % this.w;
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
    const k = (Y * this.w + X) * 4, d = this.data;
    for (let i = 0; i < 3; i++) d[k + i] = colour[i] * alpha + d[k + i] * (1 - alpha);
    d[k + 3] = alpha + d[k + 3] * (1 - alpha);
  }
  /** Lays a soft shadow of everything drawn so far underneath it. */
  castShadow(dx, dy, soft, strength, within = () => 1) {
    const { w, h, data } = this, alpha = new Float32Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    const cast = blur(alpha, w, h, soft * K * 0.6);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = Math.round(x - dx * K), Y = Math.round(y - dy * K), k = (y * w + x) * 4;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const a = cast[Y * w + X] * strength * within(x / w, y / h) * (1 - data[k + 3]);
      data[k + 3] += a;
    }
  }
  async save(name, options) {
    const { w, h, data } = this;
    await saveRGBA(name, w, h, (x, y) => {
      const k = (y * w + x) * 4, a = data[k + 3];
      return a > 0 ? [data[k] / a, data[k + 1] / a, data[k + 2] / a, a] : [90, 40, 28, 0];
    }, { scale: 1 / SUPER, quality: 78, alphaQuality: 85, ...options });
  }
  /** Rows become columns: the same cord running down instead of across. */
  turned() {
    const out = new Raster(this.h / K, this.w / K);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) for (let i = 0; i < 4; i++) out.data[(x * out.w + y) * 4 + i] = this.data[(y * this.w + x) * 4 + i];
    return out;
  }
}

/** Points every half raster px along cubic curves, with the unit tangent at each. */
function walk(curves) {
  const raw = curves.flatMap(([a, b, c, d]) => Array.from({ length: 1601 }, (_, i) => {
    const t = i / 1600, u = 1 - t;
    return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
  }));
  const step = 0.5 / K, points = [];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1], [bx, by] = raw[i], d = Math.hypot(bx - ax, by - ay);
    if (d === 0) continue;
    for (; carry <= d; carry += step) points.push({ x: ax + ((bx - ax) * carry) / d, y: ay + ((by - ay) * carry) / d, tx: (bx - ax) / d, ty: (by - ay) / d });
    carry -= d;
  }
  return { points, step };
}

/**
 * Brightness (0..1) of the cord at `s` css px along it and `x` = -1..1 across it, or null outside of its outline.
 * Lit evenly from the front: the light of the scene is added where the cord is used, because it turns with the path.
 */
function surface(kind, width, s, x, yarn) {
  const { groove, fibre, sheen, lay } = kind;
  if (kind.braid) {
    // Two sets of strands crossing in the middle, half a step apart: an ear of wheat.
    const side = x < 0 ? 0 : 0.5, pitch = lay * width * 0.5, across = Math.abs(x);
    const phase = s / pitch + side + across * 0.62, f = phase - Math.floor(phase), u = f * 2 - 1;
    const bulge = Math.sqrt(Math.max(0, 1 - (u * 0.96) ** 2)), outline = 0.86 + 0.14 * bulge;
    if (across > outline) return null;
    const round = Math.sqrt(Math.max(0, 1 - (across / outline) ** 2 * 0.92)), centre = 1 - 0.35 * Math.exp(-((across / 0.1) ** 2));
    const value = lerp(1 - groove, 1, bulge ** 0.8) * lerp(0.3, 1, round) * centre + yarn(Math.floor(phase) * 3.1 + u * 5, s * 0.5) * fibre;
    return value * 0.84 + sheen * bulge ** 5 * round ** 2;
  }
  const n = kind.strands, turn = lay * width;
  const at = phi => {
    const phase = n * (phi / (2 * Math.PI) + s / turn), f = phase - Math.floor(phase), u = f * 2 - 1;
    return { u, strand: Math.floor(phase), bulge: Math.sqrt(Math.max(0, 1 - (u * 0.97) ** 2)) };
  };
  const outline = 0.80 + 0.20 * at(x < 0 ? -Math.PI / 2 : Math.PI / 2).bulge;
  if (Math.abs(x) > outline) return null;
  const phi = Math.asin(clamp(x / outline, -1, 1)), { u, strand, bulge } = at(phi), round = Math.cos(phi);
  const lines = yarn(strand * 5.3 + u * 3.2, (s / width) * 1.1 - phi * 0.4) * fibre + Math.sin((u * 2.2 + s / width * 1.6) * Math.PI * 2) * fibre * 0.22;
  const value = lerp(1 - groove, 1, bulge ** 0.9) * lerp(0.24, 1, round ** 0.85) + lines * bulge;
  return value * 0.92 + sheen * bulge ** 4 * round ** 2;
}

/**
 * Draws a cord. `strain` thins it in the middle, `fray` opens the far end into its yarns over that many css px,
 * `light` shades the side turned away from a lamp at the upper left, `rises` darkens the start where it leaves a hole,
 * `sinks` the end where it goes into one.
 */
function lay(raster, curves, kind, width, seed, { fray = 0, strain = 0, light = 0, rises = false, sinks = false } = {}) {
  const noise = perlin(seed), random = rng(seed), { points, step } = walk(curves), total = points.length * step, radius = width / 2;
  const seamless = raster.seamless, tile = raster.w / K;
  const yarn = seamless ? (a, b) => noise(a, (b * 24) / (tile * 1.1 / width), 256, 24) : noise;
  const thickness = s => {
    const wave = seamless ? noise((s / tile) * 6, 3.3, 6) : noise(s / width / 2.2, 3.3);
    return radius * (1 + wave * kind.uneven) * (1 - strain * Math.exp(-(((s / total - 0.5) / 0.1) ** 2)));
  };
  const hair = (p, angle, length, alpha) => {
    let x = p.x, y = p.y, a = angle;
    const bend = (random() - 0.5) * 0.9 / Math.max(1, length);
    for (let i = 0; i < length * K; i++) {
      const fade = 1 - i / (length * K);
      for (let j = 0; j < SUPER * 0.9; j++) raster.over(x * K + (j - 1) * Math.sin(a), y * K - (j - 1) * Math.cos(a), kind.hair, alpha * fade * 0.6);
      x += Math.cos(a) / K;
      y += Math.sin(a) / K;
      a += bend / K * 3 + (random() - 0.5) * 0.05;
    }
  };
  const loose = amount => {
    for (let i = 0; i < total * amount; i++) {
      const p = points[(random() * points.length) | 0], along = Math.atan2(p.ty, p.tx), side = random() < 0.5 ? 1 : -1;
      const at = (random() - 0.2) * radius * 0.9 * side, q = { x: p.x - p.ty * at, y: p.y + p.tx * at };
      hair(q, along + side * (0.35 + random() * 1.1), width * (0.35 + random() * 0.75), 0.35 + random() * 0.45);
    }
  };

  loose(kind.fuzz * 0.5); // behind the cord
  for (let i = 0; i < points.length; i++) {
    const p = points[i], s = i * step, r = thickness(s), reach = r * K, lamp = (p.ty * 0.45 - p.tx * 0.89) * light;
    const depth = Math.min(rises ? smooth(0, width * 1.1, s) : 1, sinks ? smooth(0, width * 1.1, total - s) : 1);
    const torn = fray ? (total - s) / width : 9; // the strands part one after the other
    for (let j = -reach; j <= reach; j += 0.5) {
      const x = j / reach;
      if (torn < 1.2 && noise(x * 2.2, 9.1) * 0.9 + 0.45 > torn) continue;
      const value = surface(kind, width, s, x, yarn);
      if (value === null) continue;
      const v = clamp(value + x * lamp), body = mix(kind.dark, kind.light, v);
      raster.over(p.x * K - p.ty * j, p.y * K + p.tx * j, mix(HOLE, v > 0.8 && kind.sheen ? mix(body, [255, 236, 214], (v - 0.8) * kind.sheen * 2.4) : body, depth), 1);
    }
  }
  loose(kind.fuzz * 0.5);
  if (strain) { // a tuft of broken fibres where it is about to go
    for (let i = 0; i < 46; i++) {
      const p = points[clamp(Math.round(points.length * (0.5 + (random() - 0.5) * (random() < 0.7 ? 0.14 : 0.4))), 0, points.length - 1)], side = random() < 0.5 ? 1 : -1;
      hair(p, Math.atan2(p.ty, p.tx) + (random() < 0.5 ? Math.PI : 0) + side * (0.3 + random() * 0.8), width * (0.7 + random() * 1.5), 0.6 + random() * 0.4);
    }
  }
  if (fray) {
    const yarns = 14;
    for (let k = 0; k < yarns; k++) {
      const offset = (((k * 5) % yarns) / (yarns - 1) - 0.5) * 2; // drawn out of order, or it looks combed
      const back = points[Math.max(0, points.length - 1 - Math.round((width * (0.5 + random() * 1.3)) / step))], along = Math.atan2(back.ty, back.tx);
      const spread = offset * 0.7 + (random() - 0.5) * 0.35, length = fray * (0.6 + random() * 0.65) + width * 0.6;
      let x = back.x - back.ty * offset * radius * 0.8, y = back.y + back.tx * offset * radius * 0.8, a = along + spread * 0.12;
      const bend = (spread * 1.2 + (random() - 0.5) * 1.2) / length, thick = width * (0.085 + random() * 0.085), tone = 0.3 + random() * 0.65;
      for (let i = 0; i < length * K * 2; i++) {
        const t = i / (length * K * 2), r = thick * K * (1 - t * 0.74) * smooth(0, 0.12, t + 0.03);
        const depth = rises ? smooth(width * 0.35, width * 1.15, Math.hypot(x - points[0].x, y - points[0].y)) : 1;
        for (let j = -r; j <= r; j += 0.5) raster.over(x * K - Math.sin(a) * j, y * K + Math.cos(a) * j, mix(HOLE, mix(kind.dark, kind.light, clamp(tone * (0.4 + 0.75 * Math.sqrt(1 - (j / r) ** 2)) + noise(k * 3 + j / r, i / 40) * 0.18)), depth), 1);
        x += Math.cos(a) / K / 2;
        y += Math.sin(a) / K / 2;
        a += (bend / K / 2) * (t < 0.2 ? 0.2 : 1.25);
      }
    }
  }
}

/** A hole pulled through paper by a cord. */
function hole(raster, cx, cy, r, noise) {
  for (let y = Math.floor((cy - r * 2) * K); y < (cy + r * 2) * K; y++) for (let x = Math.floor((cx - r * 2) * K); x < (cx + r * 2) * K; x++) {
    const dx = x / K - cx, dy = (y / K - cy) * 1.05, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / r - noise(Math.cos(a) * 1.1 + 5, Math.sin(a) * 1.1 + 5) * 0.07;
    if (d > 1.7) continue;
    const down = dy / r;
    raster.over(x, y, [92, 62, 34], smooth(1.6, 0.9, d) * 0.38 * (0.75 - down * 0.3)); // worn, slightly sunken rim
    raster.over(x, y, [255, 248, 228], smooth(0.22, 0.05, Math.abs(d - 1.06)) * smooth(0.1, 0.9, down) * 0.55); // its lower lip faces the light
    raster.over(x, y, mix([10, 6, 4], [46, 28, 16], smooth(0.4, 1, d) * 0.7), smooth(1.02, 0.86, d));
  }
}

const straight = (x0, y0, x1, y1) => [[x0, y0], [lerp(x0, x1, 1 / 3), lerp(y0, y1, 1 / 3)], [lerp(x0, x1, 2 / 3), lerp(y0, y1, 2 / 3)], [x1, y1]];

/** A length that holds a whole number of turns, close to `wanted`. */
const seamlessLength = (kind, width, wanted) => {
  const turn = kind.lay * width * (kind.braid ? 0.5 : 1);
  return Math.round(wanted / turn) * turn;
};

export async function cords() {
  for (const [theme, kind] of Object.entries(CORDS)) {
    const noise = perlin(700);
    { // for <Cord>, which bends it along a path: 6 css px thick, drawn at whatever size is needed
      const width = 6, tile = new Raster(seamlessLength(kind, width, 126), 16, true);
      lay(tile, [straight(0, 8, tile.w / K, 8)], kind, width, 5);
      await tile.save(`${theme}/cord.webp`);
    }
    { // for <Stitches>: hangs straight, repeats down the page
      const width = 5, tile = new Raster(seamlessLength(kind, width, 88), 14, true);
      lay(tile, [straight(0, 7, tile.w / K, 7)], kind, width, 9, { light: 0.16 });
      await tile.turned().save(`${theme}/cord-y.webp`);
    }
    { // for <Cord>: a turn round the head of a pin, in the middle of the picture
      const width = 5.4, turn = kind.lay * width * (kind.braid ? 0.5 : 1 / kind.strands), r = (Math.round((Math.PI * 21) / turn) * turn) / (Math.PI * 2), bend = r * 0.5523;
      const quarter = ([ax, ay], [bx, by]) => [[22 + ax * r, 22 + ay * r], [22 + ax * r + bx * bend, 22 + ay * r + by * bend], [22 + bx * r + ax * bend, 22 + by * r + ay * bend], [22 + bx * r, 22 + by * r]];
      const loop = new Raster(44, 44), corners = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      lay(loop, corners.map((from, i) => quarter(from, corners[(i + 1) % 4])), kind, width, 11, { light: 0.3 });
      loop.castShadow(1.8, 3.4, 3, 0.55);
      await loop.save(`${theme}/loop.webp`);
    }
    const snap = async (name, w, h, at, curve, options) => {
      const r = new Raster(w, h);
      lay(r, [curve], kind, options.width, options.seed, { ...options, light: 0.2, rises: true });
      r.castShadow(options.width * 0.5, options.width * 0.8, options.width * 0.5, 0.42);
      const under = r.data;
      r.data = new Float32Array(under.length);
      hole(r, at[0], at[1], options.width * 0.92, noise);
      for (let i = 0; i < under.length; i += 4) {
        const a = under[i + 3];
        for (let c = 0; c < 3; c++) r.data[i + c] = under[i + c] + r.data[i + c] * (1 - a);
        r.data[i + 3] = a + r.data[i + 3] * (1 - a);
      }
      await r.save(`${theme}/${name}.webp`);
    };
    // the two halves of a snapped stitch in the binding
    await snap('stitch-top', 40, 44, [20, 8], [[20, 8], [20.3, 13], [24, 14], [23, 21]], { width: 4.8, seed: 73, fray: 11 });
    await snap('stitch-bottom', 40, 36, [20, 26], [[20, 26], [19.8, 22], [16, 22], [16.6, 17]], { width: 4.8, seed: 79, fray: 9 });
    // the same where the stitches are so short that these would run into each other
    await snap('stitch-top-short', 40, 26, [20, 8], [[20, 8], [20, 10], [21.6, 10.6], [21.4, 13.4]], { width: 4.8, seed: 73, fray: 5 });
    await snap('stitch-bottom-short', 40, 18, [20, 10], [[20, 10], [20, 8.4], [18.6, 7.6], [18.8, 5.6]], { width: 4.8, seed: 79, fray: 4 });
    // the break, close up: stitches gone on either side of the rip, one still holding
    await snap('snap-1', 110, 160, [30, 14], [[30, 14], [30, 44], [58, 58], [50, 104]], { width: 9.5, seed: 21, fray: 34 });
    await snap('snap-2', 90, 140, [34, 12], [[34, 12], [36, 40], [8, 56], [22, 86]], { width: 9.5, seed: 33, fray: 36 });
    await snap('snap-3', 110, 100, [30, 84], [[30, 84], [30, 58], [66, 58], [72, 28]], { width: 9.5, seed: 45, fray: 28 });
    await snap('snap-4', 100, 94, [60, 78], [[60, 78], [58, 50], [24, 58], [22, 32]], { width: 9.5, seed: 57, fray: 26 });
    {
      const r = new Raster(60, 500);
      lay(r, [[[30, 14], [31, 160], [29, 330], [30, 486]]], kind, 9.5, 63, { strain: 0.42, light: 0.2, rises: true, sinks: true });
      r.castShadow(5, 7, 5, 0.45, (_, v) => smooth(0.11, 0.075, v) + smooth(0.888, 0.925, v)); // only where paper lies behind it
      const cord = r.data;
      r.data = new Float32Array(cord.length);
      hole(r, 30, 14, 8.8, noise);
      hole(r, 30, 486, 8.8, noise);
      for (let i = 0; i < cord.length; i += 4) for (let c = 0; c < 4; c++) r.data[i + c] = cord[i + c] + r.data[i + c] * (1 - cord[i + 3]);
      await r.save(`${theme}/taut.webp`);
    }
  }
  const r = new Raster(16, 16);
  hole(r, 8, 8, 4.4, perlin(700));
  await r.save('hole.webp');
}

/** 四眼线装: one thread down the spine, wrapped round it at each of four holes. */
export async function threads() {
  for (const [theme, kind] of Object.entries(THREADS)) {
    const width = 3.4, tile = new Raster(seamlessLength(kind, width, 90), 10, true);
    lay(tile, [straight(0, 5, tile.w / K, 5)], kind, width, 83, { light: 0.16 });
    await tile.turned().save(`${theme}/thread-y.webp`);
    const wrap = new Raster(40, 14);
    lay(wrap, [[[6, 7], [14, 5.8], [26, 5.8], [42, 7]]], kind, 3.8, 91, { light: 0.2, rises: true });
    wrap.castShadow(0, 2.2, 2, 0.75);
    hole(wrap, 5, 7, 2.6, perlin(701));
    await wrap.save(`${theme}/thread-wrap.webp`);
  }
}
