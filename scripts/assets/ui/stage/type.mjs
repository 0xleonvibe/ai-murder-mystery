// Ink for the letters on black between two acts, the counterpart of ../metal.mjs `ink`.
import { blur, clamp, fbm, grain, mix, perlin, rng, saveRGB, smooth } from '../lib.mjs';

/** Pale letterpress ink: starved in the middle of large shapes, salted by the tooth of the paper. */
export async function paleInk() {
  const S = 768, slow = perlin(57), fine = perlin(58), tooth = blur(grain(S, S, rng(19)), S, S, 1, { wrap: true });
  await saveRGB('stage/ink-pale.webp', S, S, (x, y) => {
    const u = x / S, v = y / S, low = fbm(slow, u, v, 5, 5, 4);
    const salt = smooth(0.57, 0.7, tooth[y * S + x] + low * 0.12 + fbm(fine, u, v, 60, 60, 2) * 0.1);
    return mix([240, 229, 206], [34, 26, 20], clamp(salt * 0.8 + smooth(-0.15, 0.7, low) * 0.22));
  }, { quality: 45 });
}
