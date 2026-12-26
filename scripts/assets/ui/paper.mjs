// Paper stocks. 1024 px tiles shown at 512 css px; every tile repeats without a seam.
import { blur, dab, fbm, fibre, grain, lerp, mix, perlin, rng, saveRGB, saveRGBA, smooth } from './lib.mjs';

const S = 1024;

/**
 * mottle: slow unevenness of the pulp. cloud: finer unevenness. fibres and flecks: [count, longest, strength].
 * laid: ribs of the mould, [ribs per tile, strength, chain lines per tile]. watermark: how much lighter it is.
 */
const STOCKS = {
  // plain manuscript paper, machine made and quiet
  tutorial: { seed: 11, colour: [232, 219, 192], mottle: 0.034, cloud: 0.034, fibres: [2600, 60, 0.056], flecks: [90, 16, 0.34], fleck: [128, 98, 66], laid: [0, 0, 0], tooth: 0.095 },
  // hotel letter paper: cool ivory, the ribs and chains of a paper mould, a watermark
  storm: { seed: 23, colour: [223, 220, 209], mottle: 0.036, cloud: 0.030, fibres: [2800, 100, 0.062], flecks: [54, 16, 0.26], fleck: [112, 100, 88], laid: [148, 0.017, 8], tooth: 0.080, watermark: 0.062 },
  // hemp paper: yellow, long fibres everywhere, uneven
  tang: { seed: 37, colour: [219, 194, 145], mottle: 0.062, cloud: 0.040, fibres: [3400, 150, 0.070], flecks: [240, 34, 0.46], fleck: [116, 78, 36], laid: [96, 0.012, 0], tooth: 0.095 },
  // cheap form paper: grey-yellow wood pulp full of specks
  shanghai: { seed: 53, colour: [215, 205, 179], mottle: 0.040, cloud: 0.034, fibres: [2700, 50, 0.062], flecks: [620, 8, 0.42], fleck: [104, 88, 66], laid: [0, 0, 0], tooth: 0.100 },
  // evidence tags
  kraft: { seed: 71, colour: [205, 173, 124], mottle: 0.042, cloud: 0.034, fibres: [4200, 64, 0.070], flecks: [380, 16, 0.40], fleck: [116, 80, 42], laid: [64, 0.014, 0], tooth: 0.095 },
};

/** A lantern on its bracket, thinner paper = lighter. Drawn as distance fields so that it can be blurred like pulp. */
function watermark(random) {
  const mark = new Float32Array(S * S), cx = S * 0.5, cy = S * 0.5;
  const stroke = (x0, y0, x1, y1, r = 4) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
    for (let i = 0; i <= steps; i++) dab(mark, S, S, cx + lerp(x0, x1, i / steps) + (random() - 0.5), cy + lerp(y0, y1, i / steps), r, 1, { soft: 2 });
  };
  const arc = (x, y, rx, ry, from, to, r = 4) => {
    for (let a = from; a <= to; a += 0.02) dab(mark, S, S, cx + x + Math.cos(a) * rx, cy + y + Math.sin(a) * ry, r, 1, { soft: 2 });
  };
  arc(0, 0, 190, 190, 0, 6.29, 5);
  arc(0, 0, 172, 172, 0, 6.29, 2.5);
  stroke(-34, -70, 34, -70); stroke(-48, -56, 48, -56);
  stroke(-48, -56, -40, 62); stroke(48, -56, 40, 62); stroke(0, -56, 0, 62, 2.5);
  stroke(-52, 62, 52, 62); stroke(-40, 76, 40, 76);
  arc(0, -82, 20, 26, Math.PI, Math.PI * 2);
  arc(0, 22, 13, 24, 0, 6.29, 3);
  for (let i = -3; i <= 3; i++) if (i) stroke(Math.sign(i) * 74, i * 22, Math.sign(i) * (118 - Math.abs(i) * 9), i * 30, 2.5);
  return blur(mark, S, S, 3, { wrap: true });
}

export async function paper() {
  for (const [name, stock] of Object.entries(STOCKS)) {
    const { seed, colour, fleck } = stock;
    const slow = perlin(seed), fine = perlin(seed + 1), random = rng(seed + 2);
    const pulp = new Float32Array(S * S), bark = new Float32Array(S * S);
    const [fibres, longest, fibreStrength] = stock.fibres;
    for (let i = 0; i < fibres; i++) {
      const size = random();
      fibre(pulp, S, S, random, { length: 20 + size * size * longest * 1.6, radius: 0.3 + random() * 0.8, value: (random() < 0.58 ? 1 : -1) * (0.25 + random() * 0.65) });
    }
    const [flecks, fleckLength, fleckStrength] = stock.flecks;
    for (let i = 0; i < flecks; i++) fibre(bark, S, S, random, { length: 2 + random() * random() * fleckLength * 1.6, radius: 0.4 + random() * 0.75, value: 0.25 + random() * 0.6, curl: 0.16 });
    const tooth = blur(grain(S, S, random), S, S, 1, { wrap: true });
    const mark = stock.watermark ? watermark(random) : null;
    const [ribs, ribStrength, chains] = stock.laid;
    const file = name === 'kraft' ? 'kraft.webp' : `${name}/paper.webp`;
    await saveRGB(file, S, S, (x, y) => {
      const u = x / S, v = y / S, k = y * S + x;
      const mottle = fbm(slow, u, v, 4, 4, 4), cloud = fbm(fine, u, v, 26, 26, 3);
      let l = 1 + mottle * stock.mottle + cloud * stock.cloud + pulp[k] * fibreStrength + (tooth[k] - 0.5) * stock.tooth * 2 + (random() - 0.5) * 0.016;
      if (ribs) l += Math.sin((v * ribs + mottle * 0.06) * Math.PI * 2) * ribStrength * (0.75 + cloud * 0.6);
      if (chains) l -= Math.exp(-((Math.abs(((u * chains + 0.5) % 1) - 0.5) / 0.012) ** 2)) * 0.03;
      if (mark) l += mark[k] * stock.watermark * (0.85 + cloud * 0.5);
      const warm = 1 - mottle * 0.02;
      return mix([colour[0] * l, colour[1] * l, colour[2] * l * warm], fleck, bark[k] * fleckStrength);
    }, { quality: 80, smartSubsample: true });
  }
}

/** Fore-edge of a thick file: every page is one uneven line. Tiles vertically. */
export async function pages() {
  const W = 56, H = 1024, n = perlin(301), random = rng(12), page = Array.from({ length: W }, random);
  await saveRGB('pages.webp', W, H, (x, y) => {
    const k = Math.round(Math.min(W - 1, Math.max(0, x + fbm(n, x / 256, y / H, 40, 3, 2) * 0.9)));
    const l = (page[k] < 0.3 ? 0.46 : 0.82 + page[k] * 0.22) * (1 + fbm(n, x / 128 + 0.3, y / H, 60, 9, 3) * 0.16) * (0.93 + 0.07 * random());
    return [212 * l, 197 * l, 166 * l];
  }, { quality: 84 });
}

/** Red pencil: an underline that repeats, and a quick ring round something on the painting. Chalk: a dashed frame. */
export async function pencil() {
  const n = perlin(61), t = perlin(62), W = 960, H = 40;
  await saveRGBA('pencil-line.webp', W, H, (x, y) => {
    const u = x / W, centre = 20 + fbm(n, u, 0.1, 5, 2, 2) * 5.5, half = 3.6 + fbm(n, u, 0.6, 9, 2, 2) * 1.5, d = Math.abs(y - centre) - half;
    const tooth = smooth(-0.42, 0.34, t(u * 330, y / 2.6, 330, 256) + t(u * 150, y / 6 + 7, 150, 256) * 0.5 + 0.12);
    return [176, 38, 24, smooth(1.4, -1.2, d) * (0.42 + 0.58 * tooth) * (0.88 + fbm(n, u, 0.3, 12, 2, 2) * 0.24)];
  });
  const w = 208, h = 252, wobble = perlin(77), ring = new Float32Array(w * h);
  for (let i = 0; i <= 2200; i++) {
    const s = i / 2200, a = -2.35 + s * Math.PI * 2 * 1.2, R = 0.93 + s * 0.085 + wobble(Math.cos(a) * 1.1 + 3 + s * 0.9, Math.sin(a) * 1.1 + s * 0.7) * 0.085;
    const pressure = Math.min(1, 0.35 + s * 9, 0.12 + (1 - s) * 7) * (0.78 + 0.3 * wobble(s * 7, 4.4));
    dab(ring, w, h, w / 2 + Math.cos(a) * 88 * R + Math.sin(a + 0.6) * 3, h / 2 + Math.sin(a) * 109 * R + (s - 0.5) * 6, 1.6 + pressure * 4.2, 0.4 + 0.6 * pressure, { soft: 1.1 });
  }
  await saveRGBA('pencil-ring.webp', w, h, (x, y) => {
    const q = t(x / 3.4, y / 3.4) + t(x / 8 + 40, y / 8) * 0.6, on = ring[y * w + x], wax = 1 + q * 0.1;
    return [222 * wax, 66 * wax, 42 * wax, on * (0.22 + 0.78 * smooth(-0.55, 0.12, q + on * 0.35))];
  });

  // nine slices of 20 css px: an angle in every corner, one dash between two of them
  const N = 120, chalk = new Float32Array(N * N), far = N - 9;
  const dash = (x0, y0, x1, y1, seed) => {
    for (let i = 0; i <= 60; i++) {
      const s = i / 60, stray = wobble(s * 1.6 + seed, seed * 1.7) * 1.5, heavy = 1.5 + wobble(s * 3 + seed * 2.3, 0.7) * 0.7, end = Math.min(1, 0.45 + Math.min(s, 1 - s) * 6);
      dab(chalk, N, N, lerp(x0, x1, s) + (y0 === y1 ? 0 : stray), lerp(y0, y1, s) + (y0 === y1 ? stray : 0), heavy, end, { soft: 0.9 });
    }
  };
  [[8, 9, 30, 9], [50, 9, 70, 9], [90, 9, far + 1, 9], [8, far, 30, far], [50, far, 70, far], [90, far, far + 1, far]].forEach(([x0, y0, x1, y1], i) => {
    dash(x0, y0, x1, y1, i * 3.1 + 1);
    dash(y0, x0, y1, x1, i * 3.1 + 40);
  });
  await saveRGBA('chalk.webp', N, N, (x, y) => [240, 226, 194, chalk[y * N + x] * (0.34 + 0.66 * smooth(-0.5, 0.3, t(x / 2.1, y / 2.1) + t(x / 5 + 40, y / 5) * 0.5))]);
}
