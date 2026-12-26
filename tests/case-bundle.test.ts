// How cases get into the server: the generated import list matches the data on disk, and the registry checks, completes
// and sorts what it lists.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { caseData } from '../lib/cases/bundle.generated.ts';
import { getCase, loadCases } from '../lib/cases/registry.ts';
import type { CaseBundle } from '../lib/cases/registry.ts';
import type { CaseFile, HotspotRect, Id } from '@/types/case';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const bundle = (root: string, ...args: string[]) => spawnSync(process.execPath, [path.join(root, 'scripts/case/bundle.mjs'), ...args], { encoding: 'utf8' });

console.log('The generated import list:');
const real = bundle(ROOT, '--check');
check('matches the files in data/cases and data/assets', real.status === 0, real.stderr.trim());

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-bundle-'));
try {
  const at = (file: string): string => path.join(sandbox, file);
  const write = (file: string, content: unknown): void => fs.writeFileSync(at(file), JSON.stringify(content));
  for (const folder of ['scripts/case', 'lib/cases', 'data/assets']) fs.mkdirSync(at(folder), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/case/bundle.mjs'), at('scripts/case/bundle.mjs'));
  const target = at('lib/cases/bundle.generated.ts');
  const load = async (version: number) => (await import(`${pathToFileURL(target)}?${version}`)).caseData as unknown[];

  check('works before there is any case', bundle(sandbox).status === 0 && (await load(1)).length === 0);

  fs.mkdirSync(at('data/cases'));
  write('data/cases/night-train.json', { name: 'train' });
  write('data/cases/a-lake.json', { name: 'lake' });
  write('data/assets/a-lake.json', { name: 'pictures' });
  write('data/assets/a-lake.rects.json', { name: 'places' });
  write('data/assets/a-lake.voices.json', { name: 'recordings' });
  write('data/assets/audio.json', {});
  const before = fs.readFileSync(target, 'utf8');
  check('--check reports a new case and writes nothing', bundle(sandbox, '--check').status === 1 && fs.readFileSync(target, 'utf8') === before);
  bundle(sandbox);
  check('brings in every case with its pictures, places and recordings', JSON.stringify(await load(2)) === JSON.stringify([
    { id: 'a-lake', file: { name: 'lake' }, assets: { name: 'pictures' }, rects: { name: 'places' }, voices: { name: 'recordings' } },
    { id: 'night-train', file: { name: 'train' }, assets: null, rects: null, voices: null },
  ]));

  // Git may have checked the file out with Windows line ends.
  fs.writeFileSync(target, fs.readFileSync(target, 'utf8').replaceAll('\n', '\r\n'));
  const longAgo = new Date('2020-01-01');
  fs.utimesSync(target, longAgo, longAgo);
  write('data/cases/a-lake.json', { name: 'changed' });
  check('a new version of a known case leaves the list alone', bundle(sandbox).status === 0 && fs.statSync(target).mtimeMs === longAgo.getTime() && bundle(sandbox, '--check').status === 0);
} finally {
  fs.rmSync(sandbox, { recursive: true });
}

console.log('The registry:');
const caseOf = (id: string, theme: CaseFile['theme'], difficulty: CaseFile['difficulty']) => ({ id, file: { ...miniCase, id, theme, difficulty }, assets: null, rects: null, voices: null });
const sorted = loadCases([caseOf('a-hard', 'tang', 3), caseOf('c-easy', 'storm', 1), caseOf('b-easy', 'shanghai', 1), caseOf('z-first', 'tutorial', 2)]).map(entry => entry.file.id);
check('lists the tutorial first, then by difficulty and id', sorted.join() === 'z-first,b-easy,c-easy,a-hard', sorted.join());

let message = '';
try {
  loadCases([{ ...caseOf('broken-case', 'storm', 1), file: { ...miniCase, title: 7, evidence: [{ ...miniCase.evidence[0], kind: '机密正文' }] } }]);
} catch (error) {
  message = (error as Error).message;
}
check('names a broken case and the fields, without their content', ['broken-case', 'shape title', 'shape evidence.0.kind'].every(part => message.includes(part)) && !message.includes('机密'), message);
check('an unfinished picture list counts as none', loadCases([{ ...caseOf('no-art', 'storm', 1), assets: { ...miniAssets, keyart: null } }])[0].assets === null);

const inside = ({ x, y, w, h }: HotspotRect): boolean => w >= 5 && h >= 5 && x >= 0 && x + w <= 100 && y >= 0 && y + h <= 80;
const apart = (a: HotspotRect, b: HotspotRect): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
/** Hotspots without a mark whose own place is missing, under the controls of the screen or on top of another one. */
function misplaced({ file, rects }: CaseBundle, marks: Record<Id, HotspotRect>): Id[] {
  return file.scenes.flatMap(({ hotspots }) => hotspots.map(({ id }) => id).filter(id => !marks[id] && !(
    rects[id] && inside(rects[id]) && hotspots.every(other => other.id === id || apart(rects[id], rects[other.id]))
  )));
}
const crowd = [3, 5, 8, 12, 20].map((count, i) => ({
  ...miniCase.scenes[0], id: `sc_${i + 1}`, hotspots: Array.from({ length: count }, (_, k) => ({ id: `hs_${i + 1}${String(k).padStart(2, '0')}`, label: '示例', text: '示例' })),
}));
const crowded = (marks: Record<Id, HotspotRect> | null): CaseBundle => loadCases([{ ...caseOf('crowded', 'storm', 1), file: { ...miniCase, id: 'crowded', scenes: crowd }, rects: marks }])[0];
check('every hotspot gets a place before there are pictures', misplaced(crowded(null), {}).length === 0, misplaced(crowded(null), {}).join(' '));
check('always the same one', JSON.stringify(crowded(null).rects) === JSON.stringify(crowded(null).rects));
const marks: Record<Id, HotspotRect> = Object.fromEntries(crowd.flatMap(scene => [[scene.hotspots[0].id, { x: 0, y: 40, w: 60, h: 40 }], [scene.hotspots[1].id, { x: 66, y: 12, w: 24, h: 30 }]]));
const mixed = crowded(marks);
check('marked hotspots stay put and the others keep clear of them', misplaced(mixed, marks).length === 0 && Object.entries(marks).every(([id, rect]) => mixed.rects[id] === rect), misplaced(mixed, marks).join(' '));
const covered = crowded({ hs_100: { x: 0, y: 0, w: 100, h: 100 } });
check('a mark over the whole picture hides nothing for good', crowd.flatMap(scene => scene.hotspots).every(({ id }) => covered.rects[id]));
for (const { id, rects } of caseData) {
  const wrong = misplaced(getCase(id)!, (rects ?? {}) as Record<Id, HotspotRect>);
  check(`${id}: every hotspot can be tapped`, wrong.length === 0, wrong.join(' '));
}

/** Loads the registry afresh, the way a server with these settings does. */
async function showsFixture(mode: string, wanted: string): Promise<boolean> {
  Object.assign(process.env, { NODE_ENV: mode, MM_FIXTURE_CASE: wanted });
  return Boolean((await import(`../lib/cases/registry.ts?${mode}${wanted}`)).getCase(miniCase.id));
}
check('the placeholder case stays out of production unless asked for', await showsFixture('development', '') && !await showsFixture('production', '') && await showsFixture('production', '1'));

finish();
