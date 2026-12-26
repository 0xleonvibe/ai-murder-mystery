// Corrects one thing in a finished picture and leaves the rest of it alone.
//
//   node scripts/assets/edit-pictures.mjs <caseId> <theme> <edits.json>
//   node scripts/assets/edit-pictures.mjs <caseId> <theme> <edits.json> --take scenes/sc_3,…   somebody has looked and wants
//                                                                                              the last try after all
//
// edits.json: [{ picture: 'evidence/ev_07', change: what is to be different, in English, like?: 'evidence/ev_01' }]
//   `like` names a picture of the same case that shows how the thing has to look.
//
// codex compares the new picture with the old one: is it done, is everything else as it was, is nothing broken? If not,
// the painter tries again; after three tries the old picture stays, and .asset-runs/edits/<caseId>/open.json names it. What was
// replaced is kept in .asset-runs/raw-old/<caseId>.
// Afterwards case-art.sh makes the pictures ready to ship and looks where the lights and rings go. Prints ids and answers
// only: the changes come from the script.

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { ask } from './look.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const [caseId, theme, list, flag, names = ''] = process.argv.slice(2);
if (!list) {
  console.error('usage: edit-pictures.mjs <caseId> <theme> <edits.json> [--take <picture>,…]');
  process.exit(2);
}
const TRIES = 3;
const RAW = path.join(ROOT, '.asset-runs/raw', caseId);
const OLD = path.join(ROOT, '.asset-runs/raw-old', caseId);
const WORK = path.join(ROOT, '.asset-runs/edits', caseId);
const jobsOf = `.asset-runs/${caseId}.jobs.json`;
const node = (...args) => execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });

// Whatever was painted with one of these pictures as its model would count as out of date afterwards.
node('scripts/assets/image-jobs.mjs', caseId, theme);
const stale = node('scripts/assets/run-jobs.mjs', jobsOf, '--stale').trim();
if (stale) {
  console.error(`paint these first (case-art.sh): ${stale.split('\n').join(' ')}`);
  process.exit(1);
}

const flat = picture => picture.replaceAll('/', '-');
const rawOf = picture => path.join(RAW, `${picture}.png`);
const isCutOut = picture => picture.startsWith('evidence/');
const edits = JSON.parse(fs.readFileSync(list, 'utf8')).filter(({ picture, like }) => {
  const wrong = [picture, like].find(name => name && !fs.existsSync(rawOf(name)));
  if (wrong || picture.startsWith('sprites/')) console.log(`${picture}: ${wrong ? `there is no ${wrong}` : 'the other expressions would no longer match'}, left out`);
  return !wrong && !picture.startsWith('sprites/');
});

async function jobFor({ picture, change, like }) {
  const { width, height } = await sharp(rawOf(picture)).metadata();
  const shape = width === height ? 'square 1:1' : width > height ? 'landscape 3:2' : 'portrait 2:3';
  return {
    id: `${caseId}/edit/${flat(picture)}`,
    type: 'image',
    out: `.asset-runs/edits/${caseId}/${flat(picture)}.png`,
    refs: [picture, ...(like ? [like] : [])].map(name => path.relative(ROOT, rawOf(name)).replaceAll('\\', '/')),
    ...(isCutOut(picture) ? { transparent: true } : {}),
    prompt: [
      `Asset: corrected version of an existing picture of a detective game, ${shape}.`,
      'The first reference image is the current version. Reproduce it exactly: same framing, light, colours and brushwork, and everything in it in the same place at the same size.',
      `Change only this: ${change}`,
      like ? 'The second reference image shows how that thing has to look. Take nothing else from it.' : '',
      isCutOut(picture) ? 'Genuinely transparent background, no surface, no cast shadow, no hands.' : '',
      'No text, no letters, no readable writing, no watermark, no frame.',
    ].filter(Boolean).join('\n'),
  };
}

const VERDICT = {
  type: 'object', additionalProperties: false, required: ['done', 'same', 'sound'],
  properties: { done: { type: 'boolean' }, same: { type: 'boolean' }, sound: { type: 'boolean' } },
};
/** On plain grey, because codex sees nothing where a picture is transparent. */
const flattened = async (from, to) => { await sharp(from).flatten({ background: '#8a8a8a' }).resize({ width: 1400, withoutEnlargement: true }).jpeg({ quality: 92 }).toFile(to); return to; };

async function check({ picture, change }) {
  const folder = path.join(WORK, `check-${flat(picture)}`);
  fs.mkdirSync(folder, { recursive: true });
  const [before, after] = [await flattened(rawOf(picture), path.join(folder, 'before.jpg')), await flattened(path.join(WORK, `${flat(picture)}.png`), path.join(folder, 'after.jpg'))];
  return ask(folder, [
    '图一是一张画原来的样子，图二是改过的。不要运行命令，看图回答。',
    `这次只要求改一处：${change}`,
    'done：要求的改动在图二里看得出来，而且做对了。',
    'same：除此之外，构图、物件、位置、大小、颜色、光线都和图一一样。笔触的细微差别不算，整体移动或缩放超过百分之三算不一样。',
    'sound：图二没有新的毛病，例如多出来的东西、断裂、变形、残留的背景、像字的花纹。',
  ].join('\n'), [before, after], VERDICT);
}

const replaced = [];
function take({ picture }) {
  fs.mkdirSync(OLD, { recursive: true });
  const count = fs.readdirSync(OLD).filter(name => name.startsWith(`${flat(picture)}.`)).length;
  fs.copyFileSync(rawOf(picture), path.join(OLD, `${flat(picture)}.${count + 1}.png`));
  fs.copyFileSync(path.join(WORK, `${flat(picture)}.png`), rawOf(picture));
  replaced.push(picture);
}

fs.mkdirSync(WORK, { recursive: true });
const NOT_DONE = path.join(WORK, 'open.json');
let open = edits;
if (flag === '--take') {
  const left = JSON.parse(fs.readFileSync(NOT_DONE, 'utf8')), wanted = names.split(',');
  open = edits.filter(({ picture }) => left.includes(picture));
  open.filter(({ picture }) => wanted.includes(picture)).forEach(take);
  open = open.filter(({ picture }) => !wanted.includes(picture));
}
for (let attempt = 1; flag !== '--take' && attempt <= TRIES && open.length; attempt += 1) {
  for (const { picture } of open) fs.rmSync(path.join(WORK, `${flat(picture)}.png`), { force: true });
  const file = path.join(WORK, 'jobs.json');
  fs.writeFileSync(file, JSON.stringify(await Promise.all(open.map(jobFor))));
  spawnSync(process.execPath, ['scripts/assets/run-jobs.mjs', file, '--concurrency', '4'], { cwd: ROOT, stdio: 'ignore' });
  const verdicts = await Promise.all(open.map(async edit => {
    if (!fs.existsSync(path.join(WORK, `${flat(edit.picture)}.png`))) return { painted: false };
    return check(edit).catch(error => ({ error: error.message }));
  }));
  open = open.filter((edit, i) => {
    const verdict = verdicts[i], good = verdict.done && verdict.same && verdict.sound;
    console.log(`${edit.picture}, try ${attempt}: ${good ? 'taken' : JSON.stringify(verdict)}`);
    if (good) take(edit);
    return !good;
  });
}
node('scripts/assets/run-jobs.mjs', jobsOf, '--accept');
fs.writeFileSync(NOT_DONE, JSON.stringify(open.map(({ picture }) => picture)));
console.log(`${replaced.length} corrected${open.length ? `, as they were: ${open.map(({ picture }) => picture).join(' ')}` : ''}`);
