// The rip through a page: one torn line, and what each half shows of it. Two times density.
import { blur, clamp, grain, lerp, perlin, rng, saveAlpha, saveRGBA, sharp, smooth, dab } from './lib.mjs';

const W = 2800, H = 800, SLOPE = -0.16; // 1400 × 400 css px, rising to the right

export async function tear() {
  const n = perlin(101), n2 = perlin(102), n3 = perlin(103), n4 = perlin(104);
  const line = new Float32Array(W), coreTop = new Float32Array(W), coreBottom = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = x / 256;
    const ridge = (amp, f, p) => amp * (0.42 - Math.abs(n(u * f + p, p * 3.1))); // sharp turns, soft runs
    line[x] = H / 2 + SLOPE * (x - W / 2) + n(u * 0.55, 1.3) * 52 + n(u * 1.5, 4.2) * 26 + ridge(34, 2.3, 2.7) + ridge(18, 5.1, 6.1)
      + n2(u * 11, 7.7) * 6 + n2(u * 27, 3.3) * 3 + n2(u * 64, 5.1) * 1.4;
    const k = n3(u * 0.8 + 3, 2.2) * 1.15 + n3(u * 2.7, 8.8) * 0.5;
    coreTop[x] = 4 + 62 * Math.pow(smooth(-0.05, 0.95, k), 1.25) * (0.8 + 0.45 * n3(u * 7, 1.1)) + 2.4 * n3(u * 30, 6.1);
    coreBottom[x] = 4 + 66 * Math.pow(smooth(-0.05, 0.95, -k + 0.1), 1.25) * (0.8 + 0.45 * n3(u * 7, 5.1)) + 2.4 * n3(u * 33, 2.1);
  }
  const curl = blur(line, W, 1, 34, { ry: 0 }); // the low-passed line drives the light on the curl
  const signed = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const shift = n4(x / 70, y / 70) * 15 + n4(x / 21, y / 21) * 4.5;
    signed[y * W + x] = y + n4(x / 36 + 50, y / 36) * 7 - line[clamp(Math.round(x + shift), 0, W - 1)];
  }
  const tooth = blur(grain(W, H, rng(3)), W, H, 1);

  for (const [id, sign, core] of [['top', -1, coreTop], ['bot', 1, coreBottom]]) {
    // Distance to the lip: a soft fringe with a few loose fibres.
    const depth = (x, y) => sign * signed[y * W + x] + n2(x / 4.2, y / 7 + sign * 20) * 1.8 + Math.max(0, n4(x / 6.5, y / 9 + 80) - 0.25) * 7;
    await saveAlpha(`tear-${id}-mask.webp`, W, H, (x, y) => smooth(-1.2, 1.2, depth(x, y)), { alphaQuality: 90 });
    await saveRGBA(`tear-${id}-core.webp`, W, H, (x, y) => {
      const d = depth(x, y);
      if (d < -1.4) return [240, 230, 210, 0];
      const edge = core[x] + n4(x / 10, y / 10) * 6 + n2(x / 4, y / 4) * 1.6, inCore = smooth(edge + 1.2, edge - 1.2, d);
      const texture = (tooth[y * W + x] - 0.5) * 0.34 + n2(x / 7, y / 3) * 0.045 + n3(x / 30, y / 30) * 0.06;
      const l = 1 + texture - smooth(edge - 12, edge, d) * 0.24 - smooth(12, 0, d) * 0.12;
      // The printed skin: a thin contact line at the lip, then the curl catches light and rolls away.
      const e = sign * (y - curl[x]) - 18, lip = smooth(9, 0, d - edge) * 0.3;
      const light = (sign < 0 ? 0.2 : 0.3) * Math.exp(-(((e - 62) / 40) ** 2)) - 0.3 * Math.exp(-((Math.max(0, e) / 30) ** 2)) - 0.13 * Math.exp(-(((e - 165) / 62) ** 2)) - lip;
      const skin = light > 0 ? [255, 248, 230] : [64, 40, 22];
      return [lerp(skin[0], 244 * l, inCore), lerp(skin[1], 235 * l, inCore), lerp(skin[2], 216 * l, inCore), lerp(clamp(Math.abs(light) - 0.004), 1, inCore) * smooth(-1.2, 1.2, d)];
    }, { quality: 72, alphaQuality: 85 });
  }

  // What each half casts into the room behind it, baked: a live shadow on a masked sheet this large drops frames.
  // Half density; 1400 css px wide, the 400 px band plus 140 px of fall-off beyond the lip.
  for (const [id, sign, near, far] of [['top', -1, [10, 9, 0.62], [30, 34, 0.6]], ['bot', 1, [-5, 8, 0.55], [-14, 26, 0.5]]]) {
    const w = 700, h = 270, band = 200, pad = 80, tall = h + pad * 2, shape = Buffer.alloc(w * tall);
    for (let y = 0; y < tall; y++) for (let x = 0; x < w; x++) {
      const j = sign < 0 ? y - pad : y - pad - 70;
      const solid = sign < 0 ? j < 0 : j >= band, empty = sign < 0 ? j >= band : j < 0;
      shape[y * w + x] = solid ? 255 : empty ? 0 : smooth(-1.2, 1.2, sign * signed[j * 4 * W + x * 4]) * 255;
    }
    const cast = async ([dy, sigma]) => {
      const data = await sharp(shape, { raw: { width: w, height: tall, channels: 1 } }).blur(sigma / 2).extractChannel(0).raw().toBuffer();
      return (x, y) => data[clamp(y + pad - Math.round(dy / 2), 0, tall - 1) * w + x] / 255;
    };
    const a = await cast(near), b = await cast(far);
    await saveAlpha(`tear-${id}-cast.webp`, w, h, (x, y) => 1 - (1 - near[2] * a(x, y)) * (1 - far[2] * b(x, y)));
  }
}

/** Shards thrown clear of the rip, with one or two torn sides that show the white core. */
export async function scraps() {
  const S = 160;
  for (let i = 0; i < 6; i++) {
    const p = perlin(200 + i), q = rng(340 + i * 7), sidesCount = 3 + ((q() * 2.4) | 0), base = q() * 6.28, ruled = i % 2 === 0, ruleAngle = q() * 6.28;
    const sides = Array.from({ length: sidesCount }, (_, k) => {
      const a = base + (k / sidesCount) * 6.283 + (q() - 0.5) * 0.9;
      return { c: Math.cos(a), s: Math.sin(a), r: 240 * (0.13 + q() * 0.15), core: q() < 0.55 ? 5 + q() * 20 : 1.5 };
    });
    await saveRGBA(`scrap-${i + 1}.webp`, 240, 240, (x, y) => {
      const X = x - 120, Y = y - 120;
      let d = 1e9, e = 1e9;
      for (const s of sides) {
        const t = X * -s.s + Y * s.c, v = s.r - (X * s.c + Y * s.s) + p(t / 34 + s.r, s.core) * 9 + p(t / 9 + 7, s.r) * 3.4 + p(t / 3.4, s.r + 4) * 1.1;
        d = Math.min(d, v);
        e = Math.min(e, v - s.core);
      }
      d = Math.min(d, 115 - Math.hypot(X, Y));
      const alpha = smooth(-0.9, 0.9, d);
      if (alpha <= 0) return [230, 220, 200, 0];
      const core = smooth(1.2, -1.2, e + p(x / 6, y / 6) * 3), l = 1 + p(x / 3, y / 3) * 0.05 + (X * 0.0012 - Y * 0.0016);
      const rule = ruled && Math.abs(((((x * Math.cos(ruleAngle) + y * Math.sin(ruleAngle)) % 58) + 58) % 58) - 29) < 1.5 ? 0.6 : 0;
      return [lerp(lerp(212 * l, 168, rule), 245 * l, core), lerp(lerp(198 * l, 70, rule), 236 * l, core), lerp(lerp(169 * l, 48, rule), 217 * l, core), alpha];
    }, { scale: S / 240 });
  }
}

/** Paper dust hanging in the light of the rip. */
export async function dust() {
  const w = 1200, h = 800, q = rng(909), buf = new Float32Array(w * h);
  for (let i = 0; i < 260; i++) {
    const size = q();
    dab(buf, w, h, q() * w, h / 2 + (q() - 0.5) * h * (0.4 + 0.6 * q()), 0.5 + size * size * 2.2, 0.35 + q() * 0.6, { soft: 0.8 });
  }
  for (let i = 0; i < 26; i++) {
    const r = 4 + q() * 9;
    dab(buf, w, h, q() * w, q() * h, r, 0.1 + q() * 0.14, { soft: r * 0.9 });
  }
  for (let i = 0; i < 90; i++) {
    let x = q() * w, y = q() * h, a = q() * 6.28;
    const length = 6 + q() * 22, value = 0.4 + q() * 0.5, bend = (q() - 0.5) * 0.25;
    for (let k = 0; k < length; k++) {
      dab(buf, w, h, x, y, 0.4, value, { soft: 0.6 });
      x += Math.cos(a);
      y += Math.sin(a);
      a += bend;
    }
  }
  await saveRGBA('dust.webp', w, h, (x, y) => [250, 238, 212, buf[y * w + x]], { quality: 50, alphaQuality: 65 });
}
