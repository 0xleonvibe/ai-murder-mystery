// Lays the raw paintings of a case out on a few large sheets for a quick look.
//
//   node scripts/assets/contact-sheet.mjs <caseId>      → .asset-runs/sheets/<id>-{wide,sprites-N,evidence}.jpg

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..');
const caseId = process.argv[2];
const RAW = path.join(ROOT, '.asset-runs/raw', caseId);
const boxed = path.join(ROOT, '.asset-runs/rects', caseId);
const OUT = path.join(ROOT, '.asset-runs/sheets');
const list = dir => (fs.existsSync(path.join(RAW, dir)) ? fs.readdirSync(path.join(RAW, dir)).filter(f => f.endsWith('.png')).sort().map(f => path.join(RAW, dir, f)) : []);

async function sheet(name, files, columns, w, h) {
  if (!files.length) return;
  const gap = 8;
  const label = 22;
  const rows = Math.ceil(files.length / columns);
  const tiles = await Promise.all(files.map(async (file, i) => {
    const [left, top] = [gap + (i % columns) * (w + gap), gap + Math.floor(i / columns) * (h + label + gap)];
    const text = path.relative(file.startsWith(RAW) ? RAW : path.join(boxed, '..'), file).replaceAll('\\', '/').replace(/\.\w+$/, '');
    return [
      { input: await sharp(file).resize(w, h, { fit: 'contain', background: '#5b5f63' }).flatten({ background: '#5b5f63' }).jpeg({ quality: 90 }).toBuffer(), left, top },
      { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${label}"><text x="4" y="16" font-size="15" font-family="Arial" fill="#fff">${text}</text></svg>`), left, top: top + h },
    ];
  }));
  fs.mkdirSync(OUT, { recursive: true });
  const target = path.join(OUT, `${caseId}-${name}.jpg`);
  await sharp({ create: { width: gap + columns * (w + gap), height: gap + rows * (h + label + gap), channels: 3, background: '#24272a' } })
    .composite(tiles.flat()).jpeg({ quality: 84 }).toFile(target);
  console.log(path.relative(ROOT, target).replaceAll('\\', '/'), `${files.length} pictures`);
}

const scenes = list('scenes').map(file => {
  const marked = path.join(boxed, `${path.basename(file, '.png')}.jpg`);
  return fs.existsSync(marked) ? marked : file;
});
const single = ['keyart', 'interlude', 'victim'].map(name => path.join(RAW, `${name}.png`)).filter(file => fs.existsSync(file));
await sheet('wide', [...single, ...scenes, ...list('endings')], 3, 640, 427);
await sheet('evidence', list('evidence'), 6, 320, 320);
const people = fs.existsSync(path.join(RAW, 'sprites')) ? fs.readdirSync(path.join(RAW, 'sprites')).sort() : [];
for (let i = 0; i < people.length; i += 2) await sheet(`sprites-${i / 2 + 1}`, people.slice(i, i + 2).flatMap(id => list(`sprites/${id}`)), 7, 270, 405);
