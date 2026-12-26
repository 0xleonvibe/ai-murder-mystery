// Shadows that lie under paper, as nine-slice pictures for `border-image`. Baked because a live blur this wide is
// painted again whenever anything on the sheet changes. SCALE raster px per css px.
import { saveAlpha, sharp } from './lib.mjs';

const SCALE = 2;

/** [offset down, blur, opacity] in css px, like a box-shadow. */
const HIGH = [[1, 1, 0.75], [7, 12, 0.42], [26, 46, 0.52]];
const LOW = [[1, 1, 0.6], [3, 5, 0.34], [8, 14, 0.3]];

/**
 * `reach` = css px the picture extends beyond the paper on the top, right, bottom and left; `corner` = css px of paper
 * inside each slice. A `chamfer` cuts the upper corners like those of an evidence tag.
 */
async function shadow(name, layers, { reach: [top, right, bottom, left], corner, chamfer = 0 }) {
  const w = left + corner * 2 + 4 + right, h = top + corner * 2 + 4 + bottom, x1 = w - right, y1 = h - bottom, c = chamfer;
  const alpha = await Promise.all(layers.map(async ([dy, blur]) => {
    const shape = `<path transform="translate(0 ${dy})" d="M${left + c} ${top}H${x1 - c}L${x1} ${top + c}V${y1}H${left}V${top + c}Z"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * SCALE}" height="${h * SCALE}">${shape}</svg>`;
    return sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).blur(Math.max(0.5, (blur / 2) * SCALE)).raw().toBuffer();
  }));
  const W = w * SCALE;
  await saveAlpha(name, W, h * SCALE, (x, y) => 1 - layers.reduce((clear, [, , opacity], i) => clear * (1 - (alpha[i][y * W + x] / 255) * opacity), 1), { alphaQuality: 80 });
}

export async function shadows() {
  await shadow('shadow-high.webp', HIGH, { reach: [30, 56, 84, 56], corner: 24 });
  await shadow('shadow-low.webp', LOW, { reach: [12, 20, 26, 20], corner: 14 });
  await shadow('shadow-tag-high.webp', HIGH, { reach: [30, 56, 84, 56], corner: 60, chamfer: 48 });
  await shadow('shadow-tag-low.webp', LOW, { reach: [12, 20, 26, 20], corner: 30, chamfer: 22 });
}
