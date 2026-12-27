// The typeface that scripts/assets/fonts.mjs cuts: whatever the game shows is in a file of our own. Names the code points
// of missing letters, never the texts.
// Run: node --experimental-strip-types tests/typeface.test.ts

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import { toCaseCard } from '../lib/case-engine/index.ts';
import { caseData } from '../lib/cases/bundle.generated.ts';
import { getCase } from '../lib/cases/registry.ts';
import { TYPEFACE } from '../lib/typeface.ts';
import { route } from '../scripts/dev/route.ts';
import { check, finish } from './support/check.ts';
import { Game } from './support/game.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const { faces } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/assets/fonts.json'), 'utf8')) as { faces: { of: string; late: boolean; src: string; range: string }[] };

function lettersIn(range: string): string[] {
  return range.split(',').flatMap(run => {
    const [from, to = from] = run.slice(2).split('-').map(point => parseInt(point, 16));
    return Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
  });
}
const lettersOf = (chosen: typeof faces) => chosen.flatMap(({ range }) => lettersIn(range));
/** The code points in what goes to a screen that the player would see in another typeface. */
function missingIn(shown: unknown[], chosen: typeof faces): string {
  const own = new Set(lettersOf(chosen));
  return [...new Set(JSON.stringify(shown).match(/\P{C}/gu))].filter(letter => !own.has(letter)).map(letter => `U+${letter.codePointAt(0)!.toString(16).toUpperCase()}`).join(' ');
}

console.log('Letters:');
const { status, stderr } = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(ROOT, 'scripts/assets/fonts.mjs'), '--check'], { encoding: 'utf8' });
check('our own files are up to date with the code and the cases', status === 0, stderr.trim());

// Not out of the texts, where the script has them from, but out of what the engine makes of them on the way through a case.
for (const { id } of caseData) {
  const { file } = getCase(id)!, game = new Game(file), opening: unknown[] = [toCaseCard(file), game.view(null)], later: unknown[] = [toScenario(file, null)];
  game.checkInput = false;
  let hasBegun = false;
  for (const { action } of route(file)) {
    (hasBegun ? later : opening).push(game.do(action), game.view(null));
    hasBegun ||= game.state.stage === 'act1';
  }
  const known = faces.filter(face => face.of === 'interface' || face.of === id);
  check(`${id}: the first screens need no late file`, !missingIn(opening, known.filter(face => !face.late)), missingIn(opening, known.filter(face => !face.late)));
  check(`${id}: nor does any other lack a letter`, !missingIn(later, known), missingIn(later, known));
  check(`${id}: no letter is in two files`, new Set(lettersOf(known)).size === lettersOf(known).length);
}

console.log('Files:');
const folder = path.join(ROOT, 'public/fonts');
const wrong = faces.filter(({ src }) => {
  const file = path.join(ROOT, 'public', src);
  return !fs.existsSync(file) || !path.basename(src).startsWith(createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 20));
});
check('are named after what is in them', wrong.length === 0, wrong.map(({ src }) => src).join(' '));
const stray = fs.readdirSync(folder).filter(name => !faces.some(({ src }) => src === `/fonts/${name}`));
check('and are all in use', stray.length === 0, stray.join(' '));
check('the page asks for them first, and for the package after them', new RegExp(`--serif: '${TYPEFACE}', 'Noto Serif SC Variable',`).test(fs.readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')));

finish();
