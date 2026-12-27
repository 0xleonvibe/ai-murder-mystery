// Builds the painted pictures of the interface: the opening, the figures in the dark, the app icons (.asset-runs/raw/_brand/),
// the boards that the questions of a case are pinned to and the seal under the accusation (.asset-runs/raw/_ui/).
// Their briefs are in brand.jobs.json, for run-jobs.mjs.
//
//   node scripts/assets/build-brand.mjs
//
// The title screen fades from the dark to the lit version of the same picture, so the pair has to line up: the offset
// between them is measured here and corrected when it is small.
//
// Output: public/brand/<hash>.webp, data/assets/brand.json (cover, logo, stranger), public/icons/*.png, app/favicon.ico,
// public/ui/<theme>/board.webp, public/ui/stage/seal.webp

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { hashedFolder } from './store.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const raw = name => path.join(ROOT, '.asset-runs/raw/_brand', `${name}.png`);
const folder = hashedFolder(path.join(ROOT, 'public/brand'), '/brand');
const problems = [];

/** Centre of the flame, in percent of the picture: where the glow flickers and where the title screen asks for a tap. */
const COVERS = {
  wide: { flame: { x: 36.2, y: 38.5 }, width: 2560 },
  tall: { flame: { x: 50.9, y: 44.8 }, width: 1536 },
};

async function outlines(file, w, h) {
  const { data } = await sharp(file).resize(w, h, { fit: 'fill' }).greyscale().normalise().raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      out[i] = Math.min(60, Math.hypot(data[i + 1] - data[i - 1], data[i + w] - data[i - w]));
    }
  }
  return out;
}

/** How far the dark picture is shifted against the lit one, in pixels of the original. */
async function drift(lit, dark) {
  const { width, height } = await sharp(lit).metadata();
  const scale = 512 / Math.max(width, height);
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const [a, b] = await Promise.all([outlines(lit, w, h), outlines(dark, w, h)]);
  let best = { score: -1, dx: 0, dy: 0 };
  for (let dy = -8; dy <= 8; dy += 1) {
    for (let dx = -8; dx <= 8; dx += 1) {
      let sum = 0;
      let aa = 0;
      let bb = 0;
      for (let y = 10; y < h - 10; y += 1) {
        for (let x = 10; x < w - 10; x += 1) {
          const p = a[y * w + x];
          const q = b[(y + dy) * w + x + dx];
          sum += p * q;
          aa += p * p;
          bb += q * q;
        }
      }
      const score = sum / Math.sqrt(aa * bb || 1);
      if (score > best.score) best = { score, dx, dy };
    }
  }
  return { dx: Math.round(best.dx / scale), dy: Math.round(best.dy / scale), score: best.score };
}

async function emit(picture, width) {
  const source = await sharp(picture).metadata();
  const webp = async w => folder.put(await sharp(picture).resize(w, null, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 5 }).toBuffer(), '.webp');
  const tiny = await sharp(picture).resize(20).webp({ quality: 40 }).toBuffer();
  return {
    src: await webp(width),
    sm: await webp(width / 2),
    w: width,
    h: Math.round((width * source.height) / source.width),
    placeholder: `data:image/webp;base64,${tiny.toString('base64')}`,
  };
}

const cover = {};
for (const [shape, { flame, width }] of Object.entries(COVERS)) {
  const [lit, dark] = [raw(`cover-${shape}-lit`), raw(`cover-${shape}-dark`)];
  const { dx, dy, score } = await drift(lit, dark);
  console.log(`cover ${shape}: dark is off by ${dx}, ${dy} px (match ${score.toFixed(2)})`);
  if (score < 0.5 || Math.abs(dx) > 12 || Math.abs(dy) > 12) problems.push(`cover ${shape}: the two versions do not line up`);
  let aligned = await sharp(dark).toBuffer();
  if (dx || dy) {
    const pad = 16;
    const { width: w, height: h } = await sharp(dark).metadata();
    const extended = await sharp(aligned).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).toBuffer();
    aligned = await sharp(extended).extract({ left: pad + dx, top: pad + dy, width: w, height: h }).toBuffer();
  }
  cover[shape] = { flame, lit: await emit(await sharp(lit).toBuffer(), width), dark: await emit(aligned, width) };
}

/** The title lettering, in one line and in one column. One colour on nothing, so it also works as a CSS mask. */
const logo = {};
for (const [shape, long] of [['h', 1200], ['v', 1200]]) {
  const { data, info } = await sharp(raw(`logo-a-${shape}`)).trim({ threshold: 8 }).resize(long, long, { fit: 'inside', kernel: 'lanczos3' }).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toBuffer({ resolveWithObject: true });
  logo[shape] = { src: folder.put(data, '.webp'), w: info.width, h: info.height };
}

/** The suspect nobody has named yet, dressed for each theme. The number is where the face would be, in percent of the height. */
const STRANGERS = { tutorial: 18.9, storm: 17, tang: 20.8, shanghai: 18.8 };
const stranger = {};
for (const [theme, faceY] of Object.entries(STRANGERS)) {
  const picture = sharp(raw(`stranger-${theme}`));
  const { width: w, height: h } = await picture.metadata();
  const webp = async width => folder.put(await picture.clone().resize(width, null, { kernel: 'lanczos3' }).webp({ quality: 84, alphaQuality: 90, effort: 5 }).toBuffer(), '.webp');
  stranger[theme] = { src: await webp(w), sm: await webp(w / 2), w, h, faceY };
}

/** The boards were painted one by one. This brings them to one brightness, dark enough for paper, and calms their colours. */
const BOARDS = {
  tutorial: { gamma: 1.2, gain: 1.02, saturation: 0.86, hue: 0 },
  storm: { gamma: 1.1, gain: 1, saturation: 0.9, hue: 0 },
  tang: { gamma: 1, gain: 0.94, saturation: 0.62, hue: 4 },
  shanghai: { gamma: 1.34, gain: 0.94, saturation: 0.52, hue: 26 },
};
for (const [theme, { gamma, gain, saturation, hue }] of Object.entries(BOARDS)) {
  const { data, info } = await sharp(path.join(ROOT, `.asset-runs/raw/_ui/board-${theme}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lit = data.map(value => Math.min(255, Math.round(255 * (value / 255) ** (1 / gamma) * gain)));
  await sharp(lit, { raw: { width: info.width, height: info.height, channels: 3 } }).modulate({ saturation, hue }).webp({ quality: 80, effort: 6 }).toFile(path.join(ROOT, `public/ui/${theme}/board.webp`));
}
const seal = await sharp(path.join(ROOT, '.asset-runs/raw/_ui/seal-a.png')).trim({ threshold: 12 }).toBuffer();
await sharp(seal).resize(480, null, { kernel: 'lanczos3' }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(path.join(ROOT, 'public/ui/stage/seal.webp'));

folder.sweep();
fs.writeFileSync(path.join(ROOT, 'data/assets/brand.json'), `${JSON.stringify({ cover, logo, stranger }, null, 1)}\n`);

// The painting leaves room around the lantern for the round masks of Android launchers; elsewhere it can be larger.
const icons = path.join(ROOT, 'public/icons');
fs.mkdirSync(icons, { recursive: true });
const { width: side } = await sharp(raw('icon')).metadata();
const crop = Math.round(side * 0.07);
const close = await sharp(raw('icon')).extract({ left: crop, top: crop, width: side - 2 * crop, height: side - 2 * crop }).toBuffer();
const png = (picture, size) => sharp(picture).resize(size, size, { kernel: 'lanczos3' }).png({ palette: true, quality: 92, effort: 9 }).toBuffer();
fs.writeFileSync(path.join(icons, 'icon-192.png'), await png(close, 192));
fs.writeFileSync(path.join(icons, 'icon-512.png'), await png(close, 512));
fs.writeFileSync(path.join(icons, 'maskable-512.png'), await png(raw('icon'), 512));
fs.writeFileSync(path.join(icons, 'apple-touch-icon.png'), await png(close, 180));

/** An .ico file is a small directory in front of ordinary PNGs. Next refuses to decode them without an alpha channel. */
const small = await Promise.all([16, 32, 48].map(async size => ({ size, data: await sharp(close).resize(size, size).sharpen().ensureAlpha().png().toBuffer() })));
const head = Buffer.alloc(6 + 16 * small.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(small.length, 4);
let offset = head.length;
small.forEach(({ size, data }, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(size, at);
  head.writeUInt8(size, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(data.length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
fs.writeFileSync(path.join(ROOT, 'app/favicon.ico'), Buffer.concat([head, ...small.map(image => image.data)]));

console.log(`brand: 4 covers, 2 logos, 4 strangers, 5 icons, ${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length) process.exitCode = 1;
