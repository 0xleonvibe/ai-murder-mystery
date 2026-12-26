// Finds where the objects of a scene ended up in its finished picture, so that they can be tapped.
//
//   node scripts/assets/locate-hotspots.mjs <caseId> [--concurrency 8]
//
// Two different models look at every picture without knowing of each other. Where they agree the box is taken, where they
// do not a third one decides. An object that one of the two cannot see means that the painter left it out, and a job to
// paint it in is written down.
//
// Output: data/assets/<id>.rects.json (percent of the picture); .asset-runs/<id>.repair.jobs.json for run-jobs.mjs,
// empty when nothing is missing; .asset-runs/rects/<id>/<scene>.jpg with the boxes drawn in, for a look.
// Prints ids and numbers only: the descriptions come from the case.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { buildCache, readBrief, refreshCaseList, runAll, sortKeys } from './store.mjs';

const VERSION = 1;
const ROOT = path.resolve(import.meta.dirname, '../..');
const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const caseId = process.argv[2];
if (!caseId || caseId.startsWith('--')) {
  console.error('usage: locate-hotspots.mjs <caseId> [--concurrency 8]');
  process.exit(2);
}
const WORK = path.join(ROOT, '.asset-runs/rects', caseId);
const LOOKERS = ['gemini-4-neon-low', 'gemini-4-carbon-low'];
const REFEREE = 'gemini-4-neon-high';
/** Two boxes with this much in common are around the same thing. */
const SAME = 0.4;
/** Smallest box, in percent: about a fingertip on a phone. */
const MIN = { w: 6, h: 9 };

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    objects: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, visible: { type: 'boolean' }, box_2d: { type: 'array', items: { type: 'integer' }, minItems: 4, maxItems: 4 } },
        required: ['id', 'visible', 'box_2d'],
      },
    },
  },
  required: ['objects'],
});

function look(model, folder, objects) {
  const prompt = [
    'Look at the image file scene.jpg in the current directory; open it with your file viewing tool so that you really see it.',
    'Find each object below and give its tight bounding box as box_2d = [ymin, xmin, ymax, xmax], normalised to 0-1000 over the full image.',
    'If an object is not in the picture, set visible to false and box_2d to [0,0,0,0]. Never guess. Do not write any file.',
    ...objects.map(o => `${o.id}: ${o.look} (expected: ${o.where})`),
  ].join('\n');
  return new Promise((resolve, reject) => {
    const args = ['--dangerously-skip-permissions', '--model', model, '--print-timeout', '8m', '--output-format', 'json', '--json-schema', SCHEMA, '-p', prompt];
    const child = spawn('agy', args, { cwd: folder, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    let out = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.on('error', reject);
    child.on('close', () => {
      try {
        const answer = JSON.parse(out);
        if (!answer.structured_output) throw new Error(answer.error ?? answer.status);
        resolve(new Map(answer.structured_output.objects.filter(o => o.visible).map(o => [o.id, o.box_2d.map(v => v / 10)])));
      } catch (error) {
        reject(new Error(`${model}: no usable answer (${error.message})`));
      }
    });
  });
}

const area = ([y1, x1, y2, x2]) => Math.max(0, y2 - y1) * Math.max(0, x2 - x1);
function overlap(a, b) {
  const both = area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
  return both / (area(a) + area(b) - both || 1);
}

function toRect([y1, x1, y2, x2]) {
  const grow = (from, to, min) => {
    const size = Math.min(100, Math.max(min, to - from + 1.5));
    const start = Math.min(100 - size, Math.max(0, (from + to) / 2 - size / 2));
    return [Number(start.toFixed(1)), Number(size.toFixed(1))];
  };
  const [x, w] = grow(x1, x2, MIN.w);
  const [y, h] = grow(y1, y2, MIN.h);
  return { x, y, w, h };
}

async function drawBoxes(picture, rects, target) {
  const { width, height } = await sharp(picture).metadata();
  const boxes = Object.entries(rects).map(([id, r]) => {
    const [x, y, w, h] = [r.x * width, r.y * height, r.w * width, r.h * height].map(v => v / 100);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#ff3b30" stroke-width="4"/><text x="${x + 6}" y="${y + 26}" font-size="24" font-family="Arial" fill="#fff" stroke="#000" stroke-width="4" paint-order="stroke">${id}</text>`;
  });
  await sharp(picture).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${boxes.join('')}</svg>`) }]).jpeg({ quality: 82 }).toFile(target);
}

const art = readBrief(caseId);
const cache = buildCache(path.join(ROOT, '.asset-runs/cache', `${caseId}.rects.json`), VERSION);
const target = path.join(ROOT, 'data/assets', `${caseId}.rects.json`);
const before = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : {};
const all = {};
const problems = [];
const repairs = [];

await runAll(Object.entries(art.scenes).map(([sceneId, scene]) => async () => {
  const picture = path.join(ROOT, '.asset-runs/raw', caseId, 'scenes', `${sceneId}.png`);
  if (!fs.existsSync(picture)) { problems.push(`${sceneId}: not painted yet`); return; }
  const known = cache.get(sceneId, [picture]);
  let result = known;
  if (!result || result.unsure.length) {
    const folder = path.join(WORK, sceneId);
    fs.mkdirSync(folder, { recursive: true });
    await sharp(picture).jpeg({ quality: 92 }).toFile(path.join(folder, 'scene.jpg'));
    // Until there is something better, the objects stay where they were.
    for (const { id } of scene.objects) if (before[id]) all[id] = before[id];
    const [first, second] = await Promise.all(LOOKERS.map(model => look(model, folder, scene.objects)));
    const agree = (a, b) => a && b && overlap(a, b) >= SAME;
    const torn = scene.objects.filter(({ id }) => first.has(id) && second.has(id) && !agree(first.get(id), second.get(id)));
    const third = torn.length ? await look(REFEREE, folder, torn) : new Map();
    result = { rects: {}, missing: [], unsure: [] };
    for (const { id } of scene.objects) {
      const [a, b, c] = [first, second, third].map(seen => seen.get(id));
      if (!a || !b) result.missing.push(id);
      const pair = [[a, b], [a, c], [b, c]].find(([one, other]) => agree(one, other));
      if (a && b && !pair) result.unsure.push(id);
      const box = pair ? pair[0].map((v, i) => (v + pair[1][i]) / 2) : c ?? a ?? b;
      if (box) result.rects[id] = toRect(box);
    }
    await drawBoxes(picture, result.rects, path.join(WORK, `${sceneId}.jpg`));
    cache.set(sceneId, [picture], result);
  }
  Object.assign(all, result.rects);
  if (result.missing.length) {
    problems.push(`${sceneId}: not painted: ${result.missing.join(', ')}`);
    const wanted = scene.objects.filter(o => result.missing.includes(o.id)).map((o, i) => `${i + 1}. ${o.look} — ${o.where}`);
    repairs.push({
      id: `${caseId}/repair/${sceneId}`,
      type: 'image',
      out: `.asset-runs/raw/${caseId}/repair/${sceneId}.png`,
      refs: [`.asset-runs/raw/${caseId}/scenes/${sceneId}.png`],
      prompt: [
        'Asset: corrected version of an explorable background for a detective game, landscape 3:2.',
        'The reference image is the current version. Reproduce it exactly: same camera, room, light, colours, brushwork, and every object in the same place at the same size.',
        `Add only the following, clearly visible and recognisable, painted in the same style and lit by the same light, without covering anything else:\n${wanted.join('\n')}`,
        'No people, no text, no letters, no readable writing, no watermark.',
      ].join('\n'),
    });
  }
  if (result.unsure.length) problems.push(`${sceneId}: no two looks agree: ${result.unsure.join(', ')}`);
  const low = Object.entries(result.rects).filter(([, r]) => r.y + r.h / 2 > 82).map(([id]) => id);
  if (low.length) problems.push(`${sceneId}: under the interface: ${low.join(', ')}`);
}), Number(option('--concurrency', 8)), error => problems.push(error.message.split('\n')[0]));

cache.save();
// What place-marks.mjs has found out about a box holds as long as the box stays where it is.
for (const [id, rect] of Object.entries(all)) {
  const { mark, ...box } = before[id] ?? {};
  if (mark && Object.entries(box).every(([side, value]) => rect[side] === value)) rect.mark = mark;
}
// The boxes on pictures of evidence are not from here (place-details.mjs).
const details = Object.fromEntries(Object.entries(before).filter(([id]) => id.startsWith('ex_')));
fs.writeFileSync(target, `${JSON.stringify(sortKeys({ ...all, ...details }), null, 1)}\n`);
refreshCaseList();
fs.writeFileSync(path.join(ROOT, `.asset-runs/${caseId}.repair.jobs.json`), JSON.stringify(repairs, null, 1));
console.log(`${caseId}: ${Object.keys(all).length} of ${Object.values(art.scenes).flatMap(s => s.objects).length} objects placed, ${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length) process.exitCode = 1;
