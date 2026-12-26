// Light without gradients at run time: these are drawn once here and only moved, scaled and faded by the browser.
import { clamp, fbm, lerp, perlin, rng, saveRGBA, smooth } from '../lib.mjs';

/** Soft glow around a flame, white with an alpha channel: the page tints it to the light of the theme. */
export async function halo() {
  const S = 320, random = rng(5);
  await saveRGBA('stage/halo.webp', S, S, (x, y) => {
    const r = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2);
    const light = 0.62 * Math.exp(-((r / 0.2) ** 2)) + 0.3 * Math.exp(-((r / 0.46) ** 2)) + 0.08 * Math.exp(-((r / 0.8) ** 2));
    // Noise below one step of the alpha channel keeps the long falloff from breaking into rings.
    return [255, 255, 255, light * smooth(1, 0.62, r) + (random() + random() - 1) / 255];
  }, { quality: 20, alphaQuality: 100 });
}

/**
 * The room as seen by lamplight: dark everywhere, clear in the middle, with a small hot spot and hardly any haze. The
 * picture is much larger than the screen when shown, so that its edges never come into view while it follows the finger.
 */
export async function beam() {
  const S = 1024, n = perlin(61);
  await saveRGBA('stage/beam.webp', S, S, (x, y) => {
    const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5, angle = Math.atan2(dy, dx);
    const uneven = 1 + 0.06 * n(Math.cos(angle) * 1.3 + 4, Math.sin(angle) * 1.3 + 4) + 0.03 * n(Math.cos(angle) * 3.1 + 9, Math.sin(angle) * 3.1);
    const r = Math.hypot(dx, dy * 1.04) * uneven;
    const night = 0.85 * (1 - Math.exp(-((r / 116) ** 2.6)));
    const amber = 0.1 * Math.exp(-((r / 24) ** 2)) + 0.045 * Math.exp(-((r / 170) ** 2));
    const alpha = night + amber * (1 - night);
    const mixed = (dark, light) => (dark * night + light * amber * (1 - night)) / alpha;
    return [mixed(9, 255), mixed(7, 190), mixed(8, 104), alpha];
  }, { quality: 86, alphaQuality: 100 });
}

/** The thread of smoke that rises from a wick when it goes out. */
export async function smoke() {
  const W = 120, H = 320, n = perlin(71), m = perlin(72);
  await saveRGBA('stage/smoke.webp', W, H, (x, y) => {
    const t = 1 - y / H; // 0 at the wick
    const centre = W / 2 + n(t * 2.6, 1.7) * 34 * t + Math.sin(t * 7) * 7 * t, width = 2.5 + t * 19;
    const d = (x - centre) / width, edge = Math.exp(-(d * d) * 1.6), rib = Math.exp(-(((Math.abs(d) - 0.8) / 0.34) ** 2)) * 0.6;
    const broken = clamp(0.62 + fbm(m, x / W, y / H, 5, 9, 3) * 0.9);
    const light = lerp(206, 150, t);
    return [light, light * 0.98, light * 0.95, (edge * 0.42 + rib * 0.4) * broken * smooth(0, 0.06, t) * smooth(1, 0.45, t)];
  }, { quality: 60, alphaQuality: 90 });
}
