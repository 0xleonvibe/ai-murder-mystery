// Cuts the typeface of the game: Noto Serif SC with just the letters the game shows, so that a page waits for a few hundred
// kilobytes and not for a few megabytes. One part is for the interface and the shelf. Every case has two: what it says
// until the first act begins, and the rest.
//
//   node scripts/assets/fonts.mjs           cuts the parts whose letters have changed; `npm run build` does so every time
//   node scripts/assets/fonts.mjs --check   writes nothing, exit code 1 when a letter is missing
//
// Nobody can foresee the names of players and what the model makes up. They get their letters from the slices of the
// package, see lib/client/fonts.ts.
//
// Output: public/fonts/<hash>.woff2, data/assets/fonts.json (declared by app/Typeface.tsx)

import fs from 'node:fs';
import path from 'node:path';

import { toCaseCard } from '../../lib/case-engine/index.ts';
import { Game, start } from '../../tests/support/game.ts';
import { hashedFolder } from './store.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const LIST = path.join(ROOT, 'data/assets/fonts.json');
const PACKAGE = path.join(ROOT, 'node_modules/@fontsource-variable/noto-serif-sc');
const COMMAND = 'node scripts/assets/fonts.mjs';

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const isCheck = process.argv.includes('--check');

// ───────────────────────── what the game says ─────────────────────────

const lettersOf = text => new Set(text.match(/[^\p{C}\p{Default_Ignorable_Code_Point}]/gu));

/** Texts for the model, for authors and for tests. */
const NEVER_SHOWN = /^(app\/dev|lib\/agents\/prompts|lib\/case-engine\/validate|lib\/cases\/wordless)/;
const COMMENTS = /^\s*(\/\/|\/?\*).*$/gm;
/** What people and the model type in any case. */
const ALWAYS = `${String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i))}·—‘’“”…、。〈〉《》「」『』【】〔〕！（），．／：；？～`;

/** All the code there is: no word of the interface stands anywhere else. */
const code = ['app', 'components', 'lib']
  .flatMap(folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true }).map(name => `${folder}/${name.replaceAll('\\', '/')}`))
  .filter(file => /\.(tsx?|css)$/.test(file) && !NEVER_SHOWN.test(file))
  .map(file => ({ place: file, text: read(file).replace(COMMENTS, '') }));

const cases = fs.readdirSync(path.join(ROOT, 'data/cases')).filter(name => name.endsWith('.json')).map(name => JSON.parse(read(`data/cases/${name}`)));

/** Every text of a case, and the way to it. */
function textsIn(value, place) {
  if (typeof value === 'string') return [{ place, text: value }];
  return Object.entries(value ?? {}).flatMap(([key, inside]) => textsIn(inside, `${place}.${inside?.id ?? key}`));
}

/** The lobby, the prologue, and the first act as it begins. */
function openingOf(file) {
  const game = new Game(file);
  return [game.view(null), ...start.flatMap(action => [game.do(action), game.view(null)])];
}

const common = lettersOf([ALWAYS, ...code.map(({ text }) => text), JSON.stringify(cases.map(file => toCaseCard(file)))].join(''));
const parts = [{ of: 'interface', late: false, letters: common }];
for (const file of cases) {
  const opening = lettersOf(JSON.stringify(openingOf(file))).difference(common);
  parts.push(
    { of: file.id, late: false, letters: opening },
    { of: file.id, late: true, letters: lettersOf(JSON.stringify(file)).difference(common).difference(opening) },
  );
}

// ───────────────────────── what the package has ─────────────────────────

/** As CSS writes it: U+20-7E,U+3001. */
function rangeOf(letters) {
  const runs = [];
  for (const point of [...letters].map(letter => letter.codePointAt(0)).sort((a, b) => a - b)) {
    if (runs.at(-1)?.to === point - 1) runs.at(-1).to = point;
    else runs.push({ from: point, to: point });
  }
  return runs.map(({ from, to }) => [from, to].slice(from === to ? 1 : 0).map(point => point.toString(16).toUpperCase()).join('-')).map(run => `U+${run}`).join(',');
}

function lettersIn(range) {
  return range.split(',').flatMap(run => {
    const [from, to = from] = run.trim().slice(2).split('-').map(point => parseInt(point, 16));
    return Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
  });
}

/** In which slice a letter is. The stylesheet of the package tells the truth about them. */
const sliceOf = new Map();
for (const [, slice, range] of fs.readFileSync(path.join(PACKAGE, 'wght.css'), 'utf8').matchAll(/url\(\.\/files\/(.+?)\)[^}]*?unicode-range: (.+?);/g)) {
  for (const letter of lettersIn(range)) sliceOf.set(letter, slice);
}

const nowhere = letters => [...letters].filter(letter => !sliceOf.has(letter));
for (const part of parts) part.letters = part.letters.difference(new Set(nowhere(part.letters)));

/** The code point of each letter that no slice has, and where it stands. Never the text around it. */
const foreign = [...code, ...cases.flatMap(file => textsIn(file, file.id))].flatMap(({ place, text }) => nowhere(lettersOf(text)).map(letter => `  ${rangeOf([letter])} ${place}`));
if (foreign.length) {
  console.error(`The typeface does not have these letters, every device would draw them in its own way. Use others:\n${foreign.join('\n')}`);
  if (isCheck) process.exitCode = 1;
}

// ───────────────────────── cutting ─────────────────────────

/** The two big files of the package. A letter that neither has is cut out of its slice, and makes a tiny file of its own. */
const WHOLE = ['latin', 'chinese-simplified'].map(name => `noto-serif-sc-${name}-wght-normal.woff2`);
const versionOf = name => JSON.parse(read(`node_modules/${name}/package.json`)).version;
/** Anything new here cuts everything afresh. */
const madeFrom = ['@fontsource-variable/noto-serif-sc', 'subset-font'].map(name => `${name} ${versionOf(name)}`).join(', ');

const listed = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : { faces: [] };
const facesOf = part => listed.faces.filter(face => face.of === part.of && face.late === part.late);
const folder = hashedFolder(path.join(ROOT, 'public/fonts'), '/fonts');

if (isCheck) {
  const missing = parts.map(part => ({ part, count: part.letters.difference(new Set(facesOf(part).flatMap(face => lettersIn(face.range)))).size })).filter(({ count }) => count);
  if (missing.length) {
    console.error(`${missing.map(({ part, count }) => `${part.of}${part.late ? ' (late)' : ''} lacks ${count} letters`).join(', ')}. Run: ${COMMAND}`);
    process.exitCode = 1;
  }
} else {
  const cutter = openPackage();
  const faces = [], cut = [];
  for (const part of parts) {
    const known = facesOf(part), range = rangeOf(part.letters);
    const isCurrent = listed.madeFrom === madeFrom && rangeOf(known.flatMap(face => lettersIn(face.range))) === range && known.every(({ src }) => folder.keep(src));
    if (isCurrent) faces.push(...known);
    else {
      faces.push(...await cutter(part));
      cut.push(`${part.of}${part.late ? ' (late)' : ''}: ${part.letters.size} letters`);
    }
  }
  const list = `{\n  "madeFrom": ${JSON.stringify(madeFrom)},\n  "faces": [\n${faces.map(face => `    ${JSON.stringify(face)}`).join(',\n')}\n  ]\n}\n`;
  if (cut.length || faces.length !== listed.faces.length) fs.writeFileSync(LIST, list);
  folder.sweep();
  console.log(cut.length ? `Typeface cut\n  ${cut.join('\n  ')}` : 'The typeface is up to date');
}

/** Unpacks the big files when the first part needs them. */
function openPackage() {
  let opened;
  const file = name => fs.readFileSync(path.join(PACKAGE, 'files', name));
  return async ({ of, late, letters }) => {
    const { default: subsetFont } = await import('subset-font');
    opened ??= await Promise.all(WHOLE.map(async name => {
      const font = await subsetFont(file(name), '', { keepAllGlyphs: true, targetFormat: 'sfnt' });
      return { font, has: lettersOfFont(font) };
    }));
    const sources = Map.groupBy(letters, letter => opened.find(({ has }) => has.has(letter)) ?? sliceOf.get(letter));
    return Promise.all([...sources].map(async ([source, own]) => {
      const font = await subsetFont(source.font ?? file(source), own.join(''), { targetFormat: 'woff2' });
      return { of, late, src: folder.put(font, '.woff2'), range: rangeOf(own) };
    }));
  };
}

/** From its cmap table, which both of the big files keep in format 4: runs of code points, first all ends, then all starts. */
function lettersOfFont(font) {
  const names = Array.from({ length: font.readUInt16BE(4) }, (_, i) => font.toString('latin1', 12 + i * 16, 16 + i * 16));
  const table = font.readUInt32BE(20 + names.indexOf('cmap') * 16), runs = table + font.readUInt32BE(table + 8), size = font.readUInt16BE(runs + 6);
  const letters = new Set();
  for (let at = runs + 14; at < runs + 14 + size; at += 2) {
    for (let point = font.readUInt16BE(at + size + 2); point <= font.readUInt16BE(at); point += 1) letters.add(String.fromCharCode(point));
  }
  return letters;
}
