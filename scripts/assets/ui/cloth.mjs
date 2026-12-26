// Covers of the four volumes. 512 px tiles shown at 256 css px.
import { blur, fbm, fibre, grain, mix, perlin, rng, saveRGB, smooth } from './lib.mjs';

const S = 512;

/** Plain weave: brightness of the thread on top at this pixel, plus how much shadow lies between the threads. */
function weave(x, y, threads, noise) {
  const p = S / threads, i = Math.floor(x / p), j = Math.floor(y / p), u = x / p - i - 0.5, v = y / p - j - 0.5;
  const over = (i + j) % 2 === 0; // warp on top
  const across = over ? u : v, along = over ? v : u;
  const round = Math.sqrt(Math.max(0, 1 - (across * 1.9) ** 2)), dip = 1 - (along * 1.35) ** 2 * 0.55;
  const slub = noise(over ? i * 0.77 : x / 37, over ? y / 37 : j * 0.77) * 0.22;
  return round * dip * (1 + slub) * (over ? 1 : 0.9);
}

export async function cloth() {
  const slow = perlin(302), fine = perlin(303), slub = perlin(304);

  // indigo cotton
  await saveRGB('tutorial/cover.webp', S, S, (x, y) => {
    const m = fbm(slow, x / S, y / S, 4, 4, 5), l = 0.42 + weave(x, y, 128, slub) * 0.74 + m * 0.2;
    return mix([38 * l, 56 * l, 86 * l], [120, 132, 148], smooth(0.12, 0.6, m) * 0.2 * l);
  }, { quality: 70 });

  // blue-grey wool felt: no weave, only short hairs brushed one way, in which the light lies in soft drifts
  {
    const random = rng(31), nap = new Float32Array(S * S);
    for (let i = 0; i < 17000; i++) fibre(nap, S, S, random, { length: 9 + random() * 15, radius: 0.45 + random() * 0.45, value: (random() < 0.55 ? 1 : -1) * (0.3 + random() * 0.7), angle: 1.15 + (random() + random() - 1) * 0.6, curl: 0.05 });
    const soft = blur(grain(S, S, random), S, S, 0.7, { ry: 1.6, wrap: true });
    await saveRGB('storm/cover.webp', S, S, (x, y) => {
      const k = y * S + x, drift = fbm(slow, x / S + 0.13 * Math.sin((y / S) * Math.PI * 2), y / S, 6, 3, 4);
      const l = 1 + drift * 0.2 + nap[k] * 0.17 + (soft[k] - 0.5) * 0.9;
      return [44 * l, 53 * l, 68 * l];
    }, { quality: 78 });
  }

  // ochre damask: fine silk ribs, a lattice of lozenges that only shows where the light catches it
  await saveRGB('tang/cover.webp', S, S, (x, y) => {
    const cell = S / 6, u = (((x + y) / cell) % 1 + 1) % 1, v = (((x - y) / cell) % 1 + 1) % 1;
    const du = Math.abs(u - 0.5) * 2, dv = Math.abs(v - 0.5) * 2, edge = Math.max(du, dv), flower = Math.hypot(du, dv);
    const figure = smooth(0.80, 0.86, edge) * smooth(0.98, 0.93, edge) + smooth(0.36, 0.3, flower) * smooth(0.1, 0.16, flower) + smooth(0.62, 0.58, flower) * smooth(0.5, 0.54, flower) * 0.8;
    const rib = figure > 0.5 ? Math.sin((y * Math.PI * 2) / 4) : Math.sin((x * Math.PI * 2) / 4);
    const l = 0.92 + rib * 0.07 + figure * 0.17 + fbm(slow, x / S, y / S, 4, 4, 4) * 0.16 + fbm(fine, x / S, y / S, 100, 100, 1) * 0.05;
    return [142 * l, 84 * l, 38 * l];
  }, { quality: 74 });

  // dark green oilcloth: a pebbled skin, cracked where it has been bent
  await saveRGB('shanghai/cover.webp', S, S, (x, y) => {
    const u = x / S, v = y / S, pebble = Math.abs(fbm(fine, u, v, 44, 44, 2)), crack = smooth(0.035, 0, Math.abs(fbm(slow, u, v, 7, 5, 3))) * smooth(-0.1, 0.4, fbm(slub, u, v, 4, 4, 2));
    const slope = fbm(fine, u + 0.002, v + 0.002, 44, 44, 2) - fbm(fine, u - 0.002, v - 0.002, 44, 44, 2);
    const l = 0.86 + pebble * 0.34 + slope * 1.1 + fbm(slow, u, v, 3, 3, 3) * 0.12;
    return mix([32 * l, 54 * l, 44 * l], [104, 112, 92], crack * 0.42);
  }, { quality: 72 });
}
