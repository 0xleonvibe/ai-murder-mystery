// Where on a thing is the detail that a player can look at more closely?
//
//   node scripts/assets/place-details.mjs <caseId>
//
// A case names the details of its evidence (`examine`). Only the finished picture shows where the painter has put them.
// codex looks for each, then at the circle drawn there, until it is right. The boxes go into data/assets/<id>.rects.json,
// in percent of the picture of the thing, and the game draws its pencil ring around the middle of them. A detail that is
// not to be seen, on the reverse for instance, gets none: then the game finds a place for its ring by itself (pickSpots in
// components/case/dossier/closeup/body.ts). Run it whenever pictures of evidence have changed; only those are looked at
// again. Prints ids and numbers only: the descriptions come from the case.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { ask, circle } from './look.mjs';
import { buildCache, sortKeys } from './store.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const caseId = process.argv[2];
if (!caseId) {
  console.error('usage: place-details.mjs <caseId>');
  process.exit(2);
}
const WORK = path.join(ROOT, '.asset-runs/rects', caseId, 'details');
const TARGET = path.join(ROOT, 'data/assets', `${caseId}.rects.json`);
const LONGEST_SIDE = 900;
const ROUNDS = 4; // to find them, and to look at the circles

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const { evidence } = read(path.join(ROOT, 'data/cases', `${caseId}.json`)), { evidence: pictures } = read(path.join(ROOT, 'data/assets', `${caseId}.json`));
// A document is unfolded to be read, with its rings in the margin.
const things = evidence.filter(({ id, examine, document }) => examine?.length && !document && pictures[id]);
const fileOf = ({ id }) => path.join(ROOT, 'public', pictures[id].src);
const keyOf = ({ id, examine }) => `${id} ${createHash('sha256').update(JSON.stringify(examine)).digest('hex').slice(0, 12)}`;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['details'],
  properties: {
    details: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['id', 'verdict', 'box'],
        properties: { id: { type: 'string' }, verdict: { type: 'string', enum: ['on', 'beside', 'unseen'] }, box: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 } },
      },
    },
  },
};

/** id → box, or null for a detail that is not to be seen. */
const found = {};
const middle = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 });

function draw(thing) {
  const { w, h } = pictures[thing.id], scale = LONGEST_SIDE / Math.max(w, h);
  const size = { width: Math.round(w * scale), height: Math.round(h * scale) };
  const known = thing.examine.filter(({ id }) => found[id]).map(({ id }) => [id, middle(found[id])]);
  return circle(sharp(fileOf(thing)).resize({ ...size, fit: 'fill' }).flatten({ background: '#a39c8f' }), size, Object.fromEntries(known), path.join(WORK, `${thing.id}.jpg`));
}

fs.mkdirSync(WORK, { recursive: true });
const cache = buildCache(path.join(ROOT, '.asset-runs/cache', `${caseId}.details.json`), 1);
for (const thing of things) Object.assign(found, cache.get(keyOf(thing), [fileOf(thing)]));
const fresh = things.filter(({ examine }) => examine.some(({ id }) => found[id] === undefined));

let open = fresh;
for (let round = 1; round <= ROUNDS && open.length; round += 1) {
  const images = await Promise.all(open.map(draw));
  const { details } = await ask(WORK, [
    'A detective game lets its players take things into the hand and look closely at them. Each attached picture shows one of these things. Below, in the same order, is what the thing is, and the details the game draws a pencil ring around, each with the text that a player reads there.',
    'A red circle with an id shows where the ring of that detail is now. A detail without a circle has no ring yet.',
    'verdict: "on" if the centre of its circle lies on the very place that its text is about; "beside" if it does not, or if there is no circle yet; "unseen" if the picture does not show that place, because it is on the reverse or inside, or because the painter left it out.',
    'box: tightly around that place, as [left, top, right, bottom] in percent of the picture, with its middle on the place itself. [0, 0, 0, 0] if unseen.',
    'Do not run commands and do not write files. Answer with one entry for every detail.',
    ...open.map(({ name, text, examine }, i) => [`Picture ${i + 1}: ${name}. ${text}`, ...examine.map(point => `  ${point.id}: ${point.label}. ${point.text}`)].join('\n')),
  ].join('\n'), images, SCHEMA);

  const beside = [], wanted = new Set(open.flatMap(({ examine }) => examine.map(({ id }) => id)));
  for (const { id, verdict, box } of details.filter(detail => wanted.has(detail.id))) {
    if (verdict === 'on' && found[id]) continue;
    const [left, top, right, bottom] = box.map(value => Math.min(100, Math.max(0, value)));
    const seen = verdict !== 'unseen' && right > left && bottom > top;
    found[id] = seen ? Object.fromEntries(Object.entries({ x: left, y: top, w: right - left, h: bottom - top }).map(([side, value]) => [side, Math.round(value * 10) / 10])) : null;
    if (seen) beside.push(id);
  }
  console.log(`${caseId}, round ${round}: ${wanted.size} details looked at, ${beside.length} ${round === 1 ? 'found' : 'moved'}`, beside.join(' '));
  open = open.filter(({ examine }) => examine.some(({ id }) => beside.includes(id)));
}
for (const thing of fresh.filter(({ examine }) => examine.every(({ id }) => found[id] !== undefined))) {
  cache.set(keyOf(thing), [fileOf(thing)], Object.fromEntries(thing.examine.map(({ id }) => [id, found[id]])));
}
cache.save();

const ids = evidence.flatMap(({ examine }) => examine ?? []).map(({ id }) => id);
const others = Object.entries(read(TARGET)).filter(([id]) => !ids.includes(id));
const seen = Object.entries(found).filter(([, box]) => box);
fs.writeFileSync(TARGET, `${JSON.stringify(sortKeys(Object.fromEntries([...others, ...seen])), null, 1)}\n`);
console.log(`${caseId}: ${seen.length} of ${things.flatMap(({ examine }) => examine).length} details have their place${open.length ? `, not sure about ${open.map(({ id }) => id).join(' ')}` : ''}`);
