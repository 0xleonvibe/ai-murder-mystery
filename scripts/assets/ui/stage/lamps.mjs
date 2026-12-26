// One lamp per theme. Each is split into what the light changes, so that brightness is nothing but opacity at run time:
//   lamp-<name>.webp       the lamp while it is out, seen by the last cold light of the room
//   lamp-<name>-lit.webp   the same lamp burning, without its flame; laid over the first
//   lamp-<name>-flame.webp the flame alone, free to move
// Every file covers the same 600 × 960 frame except the flame, whose place is in Lamp.css.
import path from 'node:path';

import { ROOT, blur, clamp, fbm, lerp, mix, perlin, rasterAlpha, saveRGBA, sharp, smooth } from '../lib.mjs';
import { painted } from './brush.mjs';

const W = 600, H = 960, N = W * H;
const SRC = path.join(ROOT, 'scripts/assets/ui/stage/src');
const plane = make => Float32Array.from({ length: N }, (_, i) => make(i % W, (i / W) | 0, i));
const shape = body => rasterAlpha(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${body}</svg>`, W, H);

const save = (name, colour, alpha) => saveRGBA(`stage/${name}.webp`, W, H, (x, y) => {
  const i = y * W + x;
  return [...colour(i, x, y), alpha[i]];
}, { quality: 80, alphaQuality: 88 });

/** Three colour planes of a painting placed inside the frame. */
async function planes(image) {
  const raw = await image.removeAlpha().raw().toBuffer();
  return [0, 1, 2].map(c => plane((x, y, i) => raw[i * 3 + c]));
}

/** The lamp after the light has gone: a cold, quiet version that keeps every edge of the painting. */
function unlit(paint, i, { tint = [0.92, 1.02, 1.16], keep = 0.12, level = 0.34 }) {
  const l = 0.42 * paint[0][i] + 0.47 * paint[1][i] + 0.11 * paint[2][i];
  const cold = level * 255 * Math.pow(l / 255, 0.92);
  return [0, 1, 2].map(c => lerp(cold * tint[c], paint[c][i] * level, keep) + 5);
}

// ── storm: the oil lantern of the title ──────────────────────────────────

const WIRES = '<g fill="none" stroke="#000" stroke-width="12.5" stroke-linecap="round"><path d="M146 502C180 526 240 556 303 594C360 627 402 650 422 690"/><path d="M450 502C410 528 360 558 303 594C250 624 196 650 178 690"/></g>';

async function lantern() {
  const paint = await planes(sharp(path.join(SRC, 'lantern.webp')));
  // Brass and glass carry green, the red glow of the empty air around them hardly any: least of all is needed in the
  // gaps beside the globe, where the air glows most. The cord is pure red, and the deepest shadows need a hand.
  const gaps = await shape('<path d="M444 510H500L516 700H424L452 650z"/><path d="M156 510H100L84 700H176L148 650z"/>');
  const shadows = await shape('<path d="M206 236H390V300H206zM203 360H392V424H203zM113 812H476V890H113zM207 718H388V772H207zM104 888H488V934H104zM150 296H205V322H150zM392 298H452V324H392z"/>');
  const cord = await shape('<path d="M342 118H420L520 330L600 560V770H500L505 560L440 260L342 180z"/>');
  const solid = blur(plane((x, y, i) => (paint[1][i] >= (gaps[i] > 0.5 ? 20 : 8) || shadows[i] > 0.5 || (cord[i] > 0.5 && paint[0][i] > 44 && paint[0][i] > paint[1][i] * 3) ? 1 : 0)), W, H, 1);
  const room = new Uint8Array(N), queue = [];
  for (const seed of [0, 104 * W + 300, 600 * W + 125, 600 * W + 470]) { room[seed] = 1; queue.push(seed); }
  while (queue.length) {
    const k = queue.pop(), x = k % W;
    for (const n of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
      if (n >= 0 && n < N && !room[n] && solid[n] < 0.5) { room[n] = 1; queue.push(n); }
    }
  }
  const alpha = blur(plane((x, y, i) => 1 - room[i]), W, H, 1, { passes: 1 });

  // Take the painted flame out: fill its place with the glow around it, leaving the wires and the wick.
  const wires = await shape(WIRES);
  const wick = await shape('<path d="M293 697V676Q294 663 303 662Q312 663 313 676V697z"/>');
  const flame = blur(plane((x, y, i) => (x > 258 && x < 348 && y > 488 && y < 680 && paint[1][i] > 122 ? 1 : 0)), W, H, 10);
  const open = plane((x, y, i) => (flame[i] > 0.02 || wires[i] > 0.05 || x < 170 || x > 430 || y < 450 || y > 690 ? 0 : 1));
  const reach = [8, 16, 32, 64].map(r => ({ r, weight: blur(open, W, H, r) }));
  const glow = paint.map(c => {
    const seen = c.map((v, i) => v * open[i]), out = new Float32Array(N);
    for (const { r, weight } of reach) {
      const sum = blur(seen, W, H, r);
      for (let i = 0; i < N; i++) if (!out[i] && weight[i] > 0.1) out[i] = sum[i] / weight[i];
    }
    return blur(out, W, H, 12);
  });
  const gone = i => smooth(0.02, 0.5, flame[i]) * (1 - wires[i]) * (1 - wick[i]);
  const still = paint.map((c, k) => c.map((v, i) => lerp(v, glow[k][i], gone(i))));

  // Out of the glass goes the glow as well: what stays is its edges and reflections.
  const globe = await shape('<path d="M190 434H407C440 486 458 538 455 596C452 650 440 684 424 712H172C156 680 143 644 141 596C139 540 160 486 190 434z"/>');
  const inside = blur(globe, W, H, 5), haze = still.map(c => blur(c, W, H, 20));
  const dark = i => {
    const body = unlit(still, i, {});
    const detail = clamp((still[1][i] - haze[1][i]) * 0.62 + (still[2][i] - haze[2][i]) * 0.5, -14, 90);
    const glass = [13 + detail * 0.8, 17 + detail * 0.96, 23 + detail * 1.12];
    return mix(body, glass, inside[i] * (1 - wires[i] * 0.75));
  };
  await save('lamp-lantern', dark, plane((x, y, i) => alpha[i] * lerp(1, 0.86, inside[i] * (1 - wires[i]))));
  await save('lamp-lantern-lit', i => [still[0][i], still[1][i], still[2][i]], alpha);
}

/** The flame of the lantern: a teardrop in a few long strokes. 160 × 260, standing on the wick at the lower middle. */
async function flame() {
  const w = 160, h = 260, base = 232, tip = 34, n = perlin(77), m = perlin(78);
  await saveRGBA('stage/lamp-lantern-flame.webp', w, h, (x, y) => {
    const t = (base - y) / (base - tip); // 0 at the wick, 1 at the tip
    const lean = Math.sin(t * 2.4) * 3 + n(t * 2.2, 3.1) * 5 * t;
    const across = Math.abs(x - w / 2 - lean) / (t > 0 && t < 1 ? 39 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.56)), 0.8) * (1 - 0.34 * t) + 0.01 : 0.01);
    const stroke = m(x / 7, y / 46) * 0.17 + n(x / 3.2, y / 30) * 0.07;
    const body = smooth(1.06, 0.82, across + stroke * 0.7) * smooth(-0.02, 0.1, t) * smooth(1, 0.93, t);
    const heat = clamp(1.16 - across * 0.95 - Math.max(0, t - 0.3) * 0.75 + stroke);
    const root = smooth(0.2, 0.02, t) * smooth(0.75, 0.2, across); // the wick shows through the cool root
    const colour = heat > 0.62 ? mix([255, 214, 74], [255, 250, 214], smooth(0.62, 1, heat)) : mix([255, 118, 18], [255, 214, 74], smooth(0.12, 0.62, heat));
    const far = Math.hypot((x - w / 2) / 1.15, (y - 158) / 1.55), halo = 0.5 * Math.exp(-((far / 34) ** 2));
    const a = body * lerp(0.98, 0.45, root);
    const full = a + halo * (1 - a);
    return [...[0, 1, 2].map(c => (colour[c] * a + [255, 156, 44][c] * halo * (1 - a)) / Math.max(full, 0.001)), full];
  }, { quality: 84, alphaQuality: 92 });
}

// ── shanghai and tutorial: the banker's lamp, in green and in milk glass ─

const SHADE = 'M41 106C41 92 43 78 46 68C50 54 56 43 66 35C76 27 88 20 102 19C140 20 182 24 222 30C240 34 254 46 263 62C270 76 276 92 278 105Q278 109 274 110C250 115 226 117 200 117C150 115 100 109 41 107z';
const UNDER = 'M43 106C90 99 140 97 190 99C222 101 252 104 277 106L274 110C250 115 226 117 200 117C150 115 100 109 43 107z';
const STAND = [
  'M112 110H127L125 121A12.5 12.5 0 0 1 131 128H138A6.5 6.5 0 1 1 138 139.500H131A12.500 12.500 0 0 1 128 144L128 150L132.500 154V158L128.500 162.500L129.500 217L131 222L129.500 227C134 230 137.500 234 137 238C136 243 132 246 131 249L130 252L132.500 257L136 261C140 270 148 276 164 281L171 284C175 290 180 297 195 302L196.500 306L198.500 321C150 328 92 328 44 320V302C54 299 62 294 70 284L80 280C92 276 100 270 104 262L106 257L111 252L109 247C104 243 102 240 102 236C103 231 107 229 110.500 227L109 222L111 217L111.500 163L107 158V154L112 150V145A12.500 12.500 0 0 1 109 141L104 140V126L110 125A12.500 12.500 0 0 1 115 121z',
];
const RODS = '<g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><path d="M59 80L52 103Q43 122 50 127Q54 132.500 63 132L108 133" stroke-width="8.500"/><path d="M144 131L154 114" stroke-width="4"/><path d="M56 68.500L32 71Q25 73 28 79Q31 83 41 84" stroke-width="7.500"/></g><circle cx="61" cy="69" r="10.200"/><ellipse cx="79" cy="69" rx="8" ry="11.800"/><path d="M61 62H80V76H61z"/>';

async function banker() {
  const k = 2.12, left = 0, top = H - 332 * k; // the crop is 290 × 340 px; the foot of the lamp stands on the lower edge
  const at = body => shape(`<g transform="translate(${left} ${top}) scale(${k})">${body}</g>`);
  const raw = await sharp(path.join(SRC, 'banker.webp')).resize(Math.round(290 * k), Math.round(340 * k), { kernel: 'lanczos3' }).sharpen({ sigma: 1.4, m1: 0.5, m2: 1.4 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const paint = [0, 1, 2].map(c => plane((x, y) => {
    const X = x - left, Y = Math.round(y - top);
    return X < 0 || Y < 0 || X >= raw.info.width || Y >= raw.info.height ? 0 : raw.data[(Y * raw.info.width + X) * 3 + c];
  }));
  const soft = async body => blur(await at(body), W, H, 1, { passes: 1 });
  const shade = await soft(`<path d="${SHADE}"/>`), under = blur(await at(`<path d="${UNDER}"/>`), W, H, 2, { passes: 1 });
  const stand = await soft(`${STAND.map(d => `<path d="${d}"/>`).join('')}${RODS}`);
  const alpha = plane((x, y, i) => Math.max(shade[i], stand[i]));
  const fittings = await soft(RODS);
  const glassOnly = plane((x, y, i) => clamp(shade[i] - under[i]) * (1 - fittings[i]));

  /** Milk glass glows from the bulb outwards; the brushwork of the green paint stays as its texture. */
  const milk = (i, own) => {
    const x = (i % W) / k, y = (((i / W) | 0) - top) / k;
    const near = Math.exp(-(Math.hypot((x - 172) / 92, (y - 104) / 74) ** 1.7));
    const texture = clamp((own[1] * 0.8 + own[0] * 0.35 + own[2] * 0.2) / 170, 0.12, 1.25);
    const glow = near > 0.42 ? mix([246, 190, 112], [255, 243, 214], smooth(0.42, 0.95, near)) : mix([112, 66, 36], [246, 190, 112], smooth(0.02, 0.42, near));
    return glow.map(v => v * (0.8 + 0.24 * Math.pow(texture, 0.8)));
  };
  const variant = async (name, glass) => {
    const lit = [0, 1, 2].map(() => new Float32Array(N));
    for (let i = 0; i < N; i++) {
      const own = [paint[0][i], paint[1][i], paint[2][i]];
      (glass ? mix(own, glass(i, own), glassOnly[i]) : own).forEach((v, c) => { lit[c][i] = v; });
    }
    await save(`lamp-${name}-lit`, i => [lit[0][i], lit[1][i], lit[2][i]], alpha);
    await save(`lamp-${name}`, i => unlit(lit, i, { keep: glass ? 0.05 : 0.3 }).map(v => v * lerp(1, 0.42, under[i]) * lerp(1, 0.8, glass ? glassOnly[i] : 0)), alpha);
  };
  await variant('banker');
  await variant('opal', milk);
}

// ── tang: a hexagonal lantern of silk on a lacquered frame ───────────────

const SILK = 'M184 236H416C436 330 440 420 432 500C428 556 418 604 408 642H192C182 604 172 556 168 500C160 420 164 330 184 236z';
const FRAME = `
  <path d="M288 96Q300 74 312 96Q322 116 308 134H292Q278 116 288 96z"/>
  <path d="M244 134H356L364 150C388 172 420 186 462 186Q470 194 460 206H140Q130 194 138 186C180 186 212 172 236 150z"/>
  <path d="M170 206H430V238H170z"/>
  <path d="M184 640H416V670H184z"/><path d="M196 670H404L372 700H228z"/><path d="M286 700H314L308 724H292z"/>
  <path d="M176 236H190C170 330 166 420 174 500C178 556 188 604 198 642H186C172 600 164 556 160 500C152 420 158 330 176 236z"/>
  <path d="M424 236H410C430 330 434 420 426 500C422 556 412 604 402 642H414C428 600 436 556 440 500C448 420 442 330 424 236z"/>
  <path d="M236 236H247C236 330 233 420 238 500C241 556 246 604 251 642H241C234 604 229 556 226 500C221 420 226 330 236 236z"/>
  <path d="M364 236H353C364 330 367 420 362 500C359 556 354 604 349 642H359C366 604 371 556 374 500C379 420 374 330 364 236z"/>`;
const GILT = `<g fill="none" stroke="#000" stroke-width="3" stroke-linecap="round">
  <path d="M178 214H422M178 230H422M194 648H406M194 662H406"/>
  <path d="M196 222h20v0M232 222h20M268 222h20M312 222h20M348 222h20M384 222h20" stroke-width="5"/>
  <path d="M150 194C196 190 226 174 248 152M450 194C404 190 374 174 352 152M250 144H350"/></g>
  <circle cx="300" cy="222" r="7"/><circle cx="216" cy="655" r="3.500"/><circle cx="258" cy="655" r="3.500"/><circle cx="300" cy="655" r="5"/><circle cx="342" cy="655" r="3.500"/><circle cx="384" cy="655" r="3.500"/>`;
const BRANCH = `<g fill="none" stroke="#000" stroke-linecap="round"><path d="M250 612C268 560 292 520 300 470C306 430 330 398 346 372" stroke-width="7"/><path d="M286 524C274 500 262 486 252 478M304 460C290 440 284 420 286 398M322 414C332 414 342 420 352 430" stroke-width="4"/></g>
  <circle cx="286" cy="392" r="9"/><circle cx="250" cy="474" r="8"/><circle cx="348" cy="366" r="9"/><circle cx="354" cy="434" r="7"/><circle cx="312" cy="440" r="8"/><circle cx="270" cy="556" r="7"/><circle cx="333" cy="392" r="6"/>`;
const TASSEL = `<path d="M146 200H152V262H146zM448 200H454V262H448z"/><path d="M143 246H155L158 300H140zM445 246H457L460 300H442z"/>
  <path d="M292 724H308L312 742Q300 752 288 742z"/><path d="M284 744Q300 738 316 744L322 768H278z"/><path d="M278 768H322C330 830 334 880 338 934H262C266 880 270 830 278 768z"/>
  <path d="M297 0H303V78H297z"/>`;

async function silk() {
  const [cloth, frame, gilt, branch, tassel] = await Promise.all([`<path d="${SILK}"/>`, FRAME, GILT, BRANCH, TASSEL].map(shape));
  const n = perlin(131), m = perlin(132), soft = blur(frame, W, H, 5), brush = blur(branch, W, H, 1);
  const fringe = plane((x, y) => (y > 900 ? smooth(0.1, 0.5, m(x / 3.1, 2.2) - (y - 900) / 34 + 0.5) : 1));
  const alpha = plane((x, y, i) => Math.max(cloth[i], frame[i], tassel[i] * fringe[i]));
  const colour = burning => (x, y) => {
    const i = y * W + x, u = x / W, v = y / H;
    const weave = Math.sin(x * 1.9) * 0.02 + Math.sin(y * 2.1) * 0.02 + fbm(n, u, v, 7, 12, 3) * 0.12;
    const side = Math.abs(x - 300) / 140, near = Math.hypot((x - 300) / 0.92, (y - 530) / 1.42) / 190;
    // Three panels: the middle one faces us, the outer two turn away.
    const turn = side > 0.46 ? 0.8 : 1, crease = Math.exp(-(((side - 0.46) / 0.05) ** 2));
    let c;
    if (tassel[i] > frame[i] && tassel[i] > cloth[i]) {
      const l = 0.62 + 0.38 * Math.cos((x - 288) / 26) + m(x / 2.6, y / 60) * 0.5;
      c = burning ? [168 * l + 26, 34 * l + 6, 20 * l + 4] : [58 * l + 8, 15 * l + 6, 15 * l + 7];
    } else if (frame[i] > 0.5) {
      // Lacquer is nearly black: it shows as the light running along its rounded edges.
      const inner = clamp(1 - soft[i]), rim = smooth(0.08, 0.42, inner), wood = burning ? [44, 17, 12] : [21, 21, 25];
      const l = (1 + fbm(m, u, v, 5, 60, 3) * 0.6) * (1.1 - Math.min(0.5, side * 0.3));
      const spill = burning ? rim * smooth(2.3, 0.5, near) : 0, sheen = rim * smooth(0.4, -0.5, (x - 300) / 160) * (burning ? 0.35 : 1);
      c = [wood[0] * l + spill * 188 + sheen * 34, wood[1] * l + spill * 88 + sheen * 38, wood[2] * l + spill * 30 + sheen * 46];
      const g = gilt[i];
      if (g > 0) c = mix(c, burning ? [246, 188, 92] : [104, 98, 84], g * (0.72 + n(x / 9, y / 9) * 0.3));
    } else {
      const heat = clamp(1.14 - near * 0.86) * turn;
      const lit = heat > 0.58 ? mix([255, 178, 66], [255, 242, 196], smooth(0.58, 1.04, heat)) : mix([112, 40, 14], [255, 178, 66], smooth(0.02, 0.58, heat));
      const l = 1 + weave - crease * 0.2 - soft[i] * 0.5;
      const dim = 0.82 + 0.3 * Math.cos((x - 262) / 120) - (y - 236) / 1900;
      c = burning ? lit.map(q => q * l) : [62 * dim * l * turn, 62 * dim * l * turn, 61 * dim * l * turn];
      c = mix(c, burning ? [112, 40, 16] : [30, 30, 32], brush[i] * (burning ? 0.62 : 0.6) * (0.85 + n(x / 6, y / 6) * 0.4));
    }
    return c;
  };
  for (const [name, burning] of [['lamp-silk', false], ['lamp-silk-lit', true]]) {
    const pick = colour(burning), flat = [0, 1, 2].map(() => new Float32Array(N));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pick(x, y).forEach((v, c) => { flat[c][y * W + x] = clamp(v, 0, 255); });
    const done = painted(flat, W, H, { radius: 4, seed: 9 });
    await save(name, i => [done[0][i], done[1][i], done[2][i]], alpha);
  }
}

/** Behind silk or milk glass a flame is only a warm spot. */
const spot = () => saveRGBA('stage/lamp-spot.webp', 160, 160, (x, y) => {
  const r = Math.hypot(x - 80, y - 80) / 80;
  return [255, lerp(250, 206, smooth(0, 0.7, r)), lerp(222, 118, smooth(0, 0.8, r)), Math.exp(-((r / 0.44) ** 2)) * smooth(1, 0.8, r)];
}, { quality: 80, alphaQuality: 100 });

export async function lamps() {
  await lantern();
  await flame();
  await banker();
  await silk();
  await spot();
}
