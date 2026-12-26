// Brass, blackened and polished, and the inks of the letterpress. Shared by every theme.
import { blur, clamp, dab, fbm, grain, mix, perlin, rng, saveRGB, smooth } from './lib.mjs';

export async function metal() {
  const W = 1024, H = 512, patina = perlin(41), fine = perlin(42), stain = perlin(43), random = rng(8);
  const brushed = blur(grain(W, H, random).map(v => v - 0.5), W, H, 26, { ry: 0, wrap: true });
  const scratch = new Float32Array(W * H), pit = new Float32Array(W * H);
  for (let i = 0; i < 70; i++) {
    let x = random() * W, y = random() * H, a = (random() - 0.5) * 0.5 + (random() < 0.15 ? 1.2 : 0);
    const length = 20 + random() * 150;
    for (let j = 0; j < length; j++) {
      dab(scratch, W, H, x, y, 0.35, (0.2 + random() * 0.5) * Math.sin((Math.PI * j) / length), { wrap: true, soft: 0.4 });
      x += Math.cos(a);
      y += Math.sin(a);
      a += (random() - 0.5) * 0.01;
    }
  }
  for (let i = 0; i < 900; i++) pit[((random() * H) | 0) * W + ((random() * W) | 0)] = 0.4 + random() * 0.6;
  // blackened, rubbed back to the metal here and there
  await saveRGB('metal.webp', W, H, (x, y) => {
    const u = x / W, v = y / H, k = y * W + x;
    const l = 1 + brushed[k] * 2.4 + fbm(fine, u, v, 90, 45, 2) * 0.1 + fbm(patina, u, v, 5, 3, 5) * 0.34 - pit[k] * 0.35;
    return mix([34 * l, 28.5 * l, 23 * l], [150, 116, 66], smooth(0.12, 0.5, fbm(stain, u, v, 7, 4, 5, 0.6)) * 0.2 + scratch[k] * 0.34);
  }, { quality: 78 });
  // the same metal where hands have polished it
  await saveRGB('brass.webp', W, H, (x, y) => {
    const u = x / W, v = y / H, k = y * W + x;
    const l = 1 + brushed[k] * 1.5 + fbm(fine, u, v, 90, 45, 2) * 0.05 + fbm(patina, u, v, 4, 3, 5) * 0.12 + scratch[k] * 0.22 - pit[k] * 0.22;
    return mix([187 * l, 149 * l, 84 * l], [96, 68, 34], smooth(0.1, 0.62, fbm(stain, u, v, 6, 5, 5, 0.62)) * 0.5);
  }, { quality: 78 });
}

export async function ink() {
  const S = 768, slow = perlin(51), fine = perlin(52), tooth = blur(grain(S, S, rng(9)), S, S, 1, { wrap: true });
  // letterpress black: starved in the middle of large shapes, salted by the tooth of the paper
  await saveRGB('ink.webp', S, S, (x, y) => {
    const u = x / S, v = y / S, low = fbm(slow, u, v, 5, 5, 4);
    const salt = smooth(0.6, 0.72, tooth[y * S + x] + low * 0.1 + fbm(fine, u, v, 60, 60, 2) * 0.1);
    return mix([30, 22, 17], [196, 180, 152], clamp(salt * 0.62 + smooth(-0.1, 0.7, low) * 0.1));
  }, { quality: 76 });
  await saveRGB('zhu.webp', S, S, (x, y) => {
    const k = y * S + x, low = fbm(slow, y / S, x / S, 4, 4, 4), l = 1 + low * 0.14 + (tooth[k] - 0.5) * 0.22;
    return mix([164 * l, 38 * l, 26 * l], [214, 150, 124], smooth(0.63, 0.74, tooth[k] + low * 0.12) * 0.34);
  }, { quality: 78 });
}
