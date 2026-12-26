// Turns raw generated PNGs into shippable WebP plus the CaseAssets manifest.
//
//   node scripts/assets/build-images.mjs <caseId>
//
// - every image gets a full and a half size (`sm`); wide pictures also a tiny blurred placeholder
// - scenes and the key art get a small blurred version, the backdrop behind portraits and papers (a CSS blur is too heavy for tablets)
// - expression sprites are nudged so that the head stays put when the expression changes
// - faceY is measured so that portraits can be cropped around the face
//
// Output: public/cases/<id>/<hash>.webp and data/assets/<id>.json. Prints counts and problems only.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

import { buildCache, hashedFolder, refreshCaseList, runAll, sortKeys } from './store.mjs';

const VERSION = 1;
const ROOT = path.resolve(import.meta.dirname, '../..');
const caseId = process.argv[2];
if (!caseId || caseId.startsWith('--')) {
  console.error('usage: build-images.mjs <caseId>');
  process.exit(2);
}
const RAW = path.join(ROOT, '.asset-runs/raw', caseId);
const MANIFEST = path.join(ROOT, 'data/assets', `${caseId}.json`);
const folder = hashedFolder(path.join(ROOT, 'public/cases', caseId), `/cases/${caseId}`);
const cache = buildCache(path.join(ROOT, '.asset-runs/cache', `${caseId}.json`), VERSION);
const problems = [];

sharp.concurrency(2);
const raw = name => path.join(RAW, `${name}.png`);
const pngs = dir => (fs.existsSync(path.join(RAW, dir)) ? fs.readdirSync(path.join(RAW, dir)).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)).sort() : []);

/** Longest edge of the full size. Tablets show scenes edge to edge on dense screens, sprites and items do not need more. */
const LONG_EDGE = { wide: 2560, sprite: 1536, item: 1024 };

async function emit(kind, picture, quality) {
  const { width, height } = await sharp(picture).metadata();
  const scale = LONG_EDGE[kind] / Math.max(width, height);
  // Painted scenes are enlarged once with a good filter here rather than by every browser with a poor one.
  const w = Math.round(width * (kind === 'wide' ? Math.min(scale, 2) : Math.min(scale, 1)));
  const webp = async (target, q) => {
    let image = sharp(picture).resize(target, null, { kernel: 'lanczos3' });
    if (target > width) image = image.sharpen({ sigma: 0.8, m1: 0.4, m2: 1.2 });
    return folder.put(await image.webp({ quality: q, alphaQuality: 90, effort: 5 }).toBuffer(), '.webp');
  };
  const asset = { src: await webp(w, quality), sm: await webp(Math.round(w / 2), quality), w, h: Math.round((w * height) / width) };
  if (kind === 'wide') {
    const tiny = await sharp(picture).resize(20).webp({ quality: 40 }).toBuffer();
    asset.placeholder = `data:image/webp;base64,${tiny.toString('base64')}`;
  }
  return asset;
}

const files = asset => [asset.src, asset.sm, asset.blur].filter(Boolean);
/** Returns the earlier result when neither the sources nor the processing changed. */
async function cached(key, sources, make) {
  const known = cache.get(key, sources);
  if (known && files(known).every(src => folder.keep(src))) return known;
  const asset = await make();
  cache.set(key, sources, asset);
  return asset;
}

/** Where most of the detail sits, so that a portrait screen starts looking there. */
async function focus(picture) {
  const { data, info } = await sharp(picture).resize(96, 64, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  let weight = 0;
  let sum = 0;
  for (let y = 4; y < info.height * 0.78; y += 1) {
    for (let x = 1; x < info.width - 1; x += 1) {
      const edge = Math.abs(data[y * info.width + x + 1] - data[y * info.width + x - 1]) ** 1.5;
      weight += edge;
      sum += edge * x;
    }
  }
  return Math.round(Math.min(75, Math.max(25, weight ? (sum / weight / info.width) * 100 : 50)));
}

/** `soft`: with the small blurred version that lies behind portraits and papers. */
async function wide(key, quality, soft) {
  const asset = await cached(key, [raw(key)], async () => {
    const picture = await sharp(raw(key)).toBuffer();
    return { ...(await emit('wide', picture, quality)), focusX: await focus(picture) };
  });
  return soft ? { ...asset, blur: folder.put(await sharp(raw(key)).resize(320).blur(5).webp({ quality: 70 }).toBuffer(), '.webp') } : asset;
}

async function item(key) {
  return cached(key, [raw(key)], async () => {
    const image = sharp(raw(key));
    const transparent = (await image.metadata()).hasAlpha && !(await image.stats()).isOpaque;
    if (!transparent) problems.push(`${key}: background not transparent`);
    return emit('item', transparent ? await sharp(raw(key)).trim({ threshold: 8 }).toBuffer() : await image.toBuffer(), 86);
  });
}

/** Opaque extent of a sprite, and of its head (the topmost part of the figure). */
async function figure(file) {
  const { data, info } = await sharp(file).ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const solid = (x, y) => data[y * width + x] > 40;
  let top = -1;
  let covered = 0;
  for (let y = 0; y < height; y += 1) {
    let count = 0;
    for (let x = 0; x < width; x += 2) if (solid(x, y)) count += 1;
    covered += count * 2;
    if (top === -1 && count > 4) top = y;
  }
  if (top === -1) return null;
  const band = Math.round((height - top) * 0.13);
  let left = width;
  let right = 0;
  for (let y = top; y < top + band; y += 2) {
    for (let x = 0; x < width; x += 1) if (solid(x, y)) { left = Math.min(left, x); right = Math.max(right, x); }
  }
  return { width, height, top, headX: (left + right) / 2, headW: right - left, coverage: covered / (width * height) };
}

async function sprite(id, emotion, base) {
  const key = `sprites/${id}/${emotion}`;
  return cached(key, [raw(`sprites/${id}/neutral`), raw(key)], async () => {
    const reference = await base;
    const fig = await figure(raw(key));
    if (!reference || !fig || fig.coverage > 0.92 || fig.coverage < 0.12) throw new Error(`${key}: background not transparent or figure missing`);
    const dx = Math.round(reference.headX - fig.headX);
    const dy = Math.round(reference.top - fig.top);
    const scale = fig.headW / reference.headW;
    const near = fig.width === reference.width && fig.height === reference.height && Math.abs(dx) <= 60 && Math.abs(dy) <= 60;
    if (!near || scale < 0.88 || scale > 1.14) problems.push(`${key}: does not line up with neutral (dx ${dx}, dy ${dy}, scale ${scale.toFixed(2)})`);
    let picture = await sharp(raw(key)).ensureAlpha().toBuffer();
    if (near && (dx || dy)) {
      const pad = 64;
      const extended = await sharp(picture).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
      picture = await sharp(extended).extract({ left: pad - dx, top: pad - dy, width: fig.width, height: fig.height }).toBuffer();
    }
    const asset = await emit('sprite', picture, 86);
    // The middle of the face sits about 14.5% down a figure cut at mid-thigh.
    asset.faceY = Number((((reference.top + (reference.height - reference.top) * 0.145) / reference.height) * 100).toFixed(1));
    return asset;
  });
}

const assets = { caseId, keyart: null, scenes: {}, sprites: {}, evidence: {}, endings: {} };
const jobs = [];
for (const name of ['keyart', 'interlude', 'victim']) if (fs.existsSync(raw(name))) jobs.push(async () => { assets[name] = await wide(name, 82, name === 'keyart'); });
for (const id of pngs('scenes')) jobs.push(async () => { assets.scenes[id] = await wide(`scenes/${id}`, 82, true); });
for (const id of pngs('endings')) jobs.push(async () => { assets.endings[id] = await wide(`endings/${id}`, 82, false); });
for (const id of pngs('evidence')) jobs.push(async () => { assets.evidence[id] = await item(`evidence/${id}`); });
const people = fs.existsSync(path.join(RAW, 'sprites')) ? fs.readdirSync(path.join(RAW, 'sprites')).sort() : [];
for (const id of people) {
  if (!fs.existsSync(raw(`sprites/${id}/neutral`))) { problems.push(`sprites/${id}: no neutral sprite`); continue; }
  let measured;
  const base = { then: (resolve, reject) => (measured ??= figure(raw(`sprites/${id}/neutral`))).then(resolve, reject) };
  for (const emotion of pngs(`sprites/${id}`)) jobs.push(async () => { (assets.sprites[id] ??= {})[emotion] = await sprite(id, emotion, base); });
}
await runAll(jobs, Math.floor(os.cpus().length / 2), error => problems.push(error.message.split('\n')[0]));

if (!assets.keyart) problems.push('keyart missing');
fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
fs.writeFileSync(MANIFEST, `${JSON.stringify(sortKeys(assets), null, 1)}\n`);
refreshCaseList();
cache.save();
if (!problems.length) folder.sweep();
console.log(`${caseId}: ${jobs.length} images, ${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length) process.exitCode = 1;
