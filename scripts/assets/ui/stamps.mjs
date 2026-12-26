// Seal impressions, one set per theme. The shape is vector, the wear is procedural: uneven pressure, the tooth of the
// paper showing through, ink squeezed out along the edges. Also writes components/kit/stamps.json (width ÷ height).
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, blur, clamp, dab, fbm, grain, lerp, mix, perlin, rasterAlpha, rng, saveRGBA, smooth } from './lib.mjs';
import { SEAL } from './seal-script.mjs';

const FONTS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'glyphs.json'), 'utf8'));

const KINDS = {
  recorded: '记录在案', untrue: '不实', concluded: '定论', closed: '结案', cold: '悬案', seen: '已勘', sealed: '封',
  'rank-S': 'S', 'rank-A': 'A', 'rank-B': 'B', 'rank-C': 'C',
};
const VERMILION = { deep: [150, 26, 16], light: [196, 52, 34] };
const COLD = { deep: [34, 42, 56], light: [70, 82, 100] }; // a cold case is closed in another ink

const EM = 100;
const f = v => +v.toFixed(2);

function glyph(font, char, x, y, w, h, line) {
  if (font === 'seal') {
    const d = SEAL[char].map(points => `M${points.map(([px, py]) => `${f(x + w * (0.05 + px * 0.9))} ${f(y + h * (0.05 + py * 0.9))}`).join('L')}`).join('');
    return `<path d="${d}" fill="none" stroke="#000" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="square"/>`;
  }
  const { upm, glyphs } = FONTS[font === 'sans' ? 'sans' : 'serif'], g = glyphs[char], latin = char <= 'Z';
  // Chinese glyphs sit in an em box with the baseline at 0.88; capitals are centred on their own height.
  const sx = w / upm, sy = h / upm, top = latin ? y + h * 0.5 + 0.365 * h : y + h * 0.88;
  return `<path transform="translate(${f(x + (w - g.w * sx) / 2)} ${f(top)}) scale(${sx} ${-sy})" d="${g.d}"/>`;
}

/** Lays characters out on a grid inside a frame. `cell` = [width, height] of a character in ems of 100, `line` = how thick carved strokes are. */
function layout(text, { font, cell, columns, pad, gap = 4, line, frame }) {
  const chars = [...text], cols = Math.min(columns, chars.length), rows = Math.ceil(chars.length / cols);
  const [cw, ch] = cell, width = cols * cw + (cols - 1) * gap + 2 * (pad + frame.depth), height = rows * ch + (rows - 1) * gap + 2 * (pad + frame.depth);
  const thick = font === 'seal' && chars.some(char => SEAL[char].length > 9) ? line * 0.84 : line; // or 勘 and 悬 run together
  const type = chars.map((char, i) => glyph(font, char, pad + frame.depth + (i % cols) * (cw + gap), pad + frame.depth + Math.floor(i / cols) * (ch + gap), cw, ch, thick)).join('');
  return { body: frame.draw(width, height) + type, width, height };
}

const box = (w, h, inset, thick, radius) => `<rect x="${inset + thick / 2}" y="${inset + thick / 2}" width="${f(w - 2 * inset - thick)}" height="${f(h - 2 * inset - thick)}" rx="${radius}" fill="none" stroke="#000" stroke-width="${thick}"/>`;
const clipped = (w, h, inset, thick, corner) => {
  const a = inset + thick / 2, r = w - a, b = h - a, c = corner;
  return `<path d="M${a + c} ${a}H${r - c}L${r} ${a + c}V${b - c}L${r - c} ${b}H${a + c}L${a} ${b - c}V${a + c}Z" fill="none" stroke="#000" stroke-width="${thick}"/>`;
};
const ring = (w, h, inset, thick) => `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - inset - thick / 2}" ry="${h / 2 - inset - thick / 2}" fill="none" stroke="#000" stroke-width="${thick}"/>`;

/** How each theme cuts its seals: `long` for four characters, `pair` for two, `single` for one. */
const THEMES = {
  tutorial: { // a school-room seal: soft square
    seed: 7, wear: 0.5, frame: { depth: 9, draw: (w, h) => box(w, h, 0, 9, 24) },
    long: { font: 'serif', cell: [90, 92], columns: 2, pad: 13 }, pair: { font: 'serif', cell: [76, 118], columns: 2, pad: 13 }, single: { font: 'serif', cell: [112, 112], columns: 1, pad: 14 },
  },
  storm: { // the rubber stamp of a front desk: long, thick and thin line
    seed: 19, wear: 0.62, frame: { depth: 18, draw: (w, h) => box(w, h, 0, 9, 3) + box(w, h, 15, 3, 1) },
    long: { font: 'serif', cell: [86, 100], columns: 4, pad: 14, gap: 6 }, pair: { font: 'serif', cell: [94, 100], columns: 2, pad: 14, gap: 10 }, single: { font: 'serif', cell: [104, 100], columns: 1, pad: 16 },
  },
  tang: { // a bronze seal: square, even lines that fill the field
    seed: 31, wear: 0.5, frame: { depth: 10, draw: (w, h) => box(w, h, 0, 10, 5) },
    long: { font: 'seal', cell: [84, 84], columns: 2, pad: 6, gap: 6, line: 8.2 }, pair: { font: 'seal', cell: [76, 146], columns: 2, pad: 5, gap: 4, line: 10.4 }, single: { font: 'seal', cell: [118, 118], columns: 1, pad: 8, line: 11.6 },
  },
  shanghai: { // an office stamp: two equal lines, clipped corners, plain heavy type
    seed: 43, wear: 0.7, frame: { depth: 21, draw: (w, h) => clipped(w, h, 0, 6, 15) + clipped(w, h, 13, 6, 10) },
    long: { font: 'sans', cell: [86, 92], columns: 4, pad: 11, gap: 9 }, pair: { font: 'sans', cell: [96, 96], columns: 2, pad: 11, gap: 14 }, single: { font: 'sans', cell: [100, 100], columns: 1, pad: 14 },
  },
};
/** The verdict on the player: a round seal in every theme, so that it never looks like a verdict on a statement. */
const RANK = { cell: [112, 112], columns: 1, pad: 20, line: 13.5 };
const RANK_FRAMES = {
  tutorial: { depth: 9, draw: (w, h) => ring(w, h, 0, 9) },
  storm: { depth: 18, draw: (w, h) => ring(w, h, 0, 9) + ring(w, h, 15, 3) },
  tang: { depth: 12, draw: (w, h) => ring(w, h, 0, 12) },
  shanghai: { depth: 21, draw: (w, h) => ring(w, h, 0, 6) + ring(w, h, 13, 6) },
};

async function press(name, { body, width, height }, { seed, wear, ink, size, spatter = 0 }) {
  const margin = EM * 0.14, W = width + margin * 2, H = height + margin * 2, w = Math.round(size * Math.sqrt(W / H)), h = Math.round(size * Math.sqrt(H / W));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${W} ${H}">${body}</svg>`;
  const slow = perlin(seed), rough = perlin(seed + 1), random = rng(seed), px = w / W; // raster px per svg unit
  const soft = blur(await rasterAlpha(svg, w, h), w, h, 1.5 * px), inked = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / px, v = y / px; // the outline wanders a little: hand cut, then worn
    inked[y * w + x] = smooth(0.4, 0.6, soft[y * w + x] + rough(u / 5, v / 5) * 0.12 + rough(u / 17 + 9, v / 17) * 0.13);
  }
  const around = blur(inked, w, h, 4.5 * px), tooth = blur(grain(w, h, random), w, h, 1), dots = new Float32Array(w * h);
  for (let i = 0; i < spatter; i++) {
    const a = random() * 6.283, d = 0.3 + random() ** 1.6 * 0.22;
    dab(dots, w, h, w / 2 + Math.cos(a) * w * d, h / 2 + Math.sin(a) * h * (d + 0.05), (0.35 + random() ** 4 * 3) * px, 0.92);
  }
  const lean = [Math.cos(seed), Math.sin(seed)];
  await saveRGBA(name, w, h, (x, y) => {
    const k = y * w + x, pressure = 0.5 + 0.5 * ((x / w - 0.5) * lean[0] + (y / h - 0.5) * lean[1]) + fbm(slow, x / w, y / h, 3, 3, 3) * 0.75;
    const bare = smooth(0.4, 0.6, tooth[k] + (pressure - 0.5) * 0.32 * wear + 0.13 - wear * 0.09), rim = clamp(inked[k] - around[k]) * 1.5;
    const alpha = Math.max(inked[k] * clamp(lerp(1, bare, wear) * (0.8 + 0.2 * pressure) + rim * 0.35), dots[k]);
    return [...mix(ink.deep, ink.light, clamp(0.55 - rim * 0.9 - (pressure - 0.5) * 0.5)), alpha];
  }, { quality: 74, alphaQuality: 80 });
  return +(w / h).toFixed(3);
}

export async function stamps() {
  const ratios = {};
  for (const [theme, style] of Object.entries(THEMES)) {
    ratios[theme] = {};
    for (const [i, [kind, text]] of Object.entries(KINDS).entries()) {
      const rank = kind.startsWith('rank-'), cut = text.length > 2 ? style.long : text.length === 2 ? style.pair : style.single;
      const shape = rank ? layout(text, { ...RANK, font: style.single.font, frame: RANK_FRAMES[theme] }) : layout(text, { ...cut, frame: style.frame });
      ratios[theme][kind] = await press(`${theme}/stamp-${kind}.webp`, shape, {
        seed: style.seed + i * 13, wear: style.wear, ink: kind === 'cold' ? COLD : VERMILION,
        size: kind === 'untrue' ? 640 : 320, // the break shows it close up
        spatter: kind === 'untrue' ? 80 : 0,
      });
    }
  }
  fs.writeFileSync(path.join(ROOT, 'components/kit/stamps.json'), `${JSON.stringify(ratios, null, 2)}\n`);
}
