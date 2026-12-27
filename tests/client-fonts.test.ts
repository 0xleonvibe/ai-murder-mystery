// lib/client/fonts.ts: the words of a view get their letters ahead, from our own files first, and from the slices of the
// package little by little and once. How a browser draws them is a matter for scripts/e2e/device.mjs.
// Run: node --experimental-strip-types tests/client-fonts.test.ts

import { registerHooks } from 'node:module';

import { page, settle } from './client-browser.ts';

import { loadFont } from '../lib/client/fonts.ts';
import { TYPEFACE } from '../lib/typeface.ts';
import { check, finish } from './support/check.ts';

/** Node cannot read a stylesheet. This one is asked for in vain at first. */
let asksForList = 0;
registerHooks({
  resolve(name, context, next) {
    if (!name.endsWith('.css')) return next(name, context);
    asksForList += 1;
    if (asksForList === 1) throw new Error('NetworkError');
    return { url: 'data:text/javascript,', format: 'module', shortCircuit: true };
  },
});

/** A rule in a stylesheet, and the file it names. */
class Face {
  family = `"${TYPEFACE}"`;
  status = 'unloaded';
  unicodeRange: string;
  cssText: string;
  constructor(range: string) { this.unicodeRange = range; this.cssText = `rule for ${range}`; }
  style = { getPropertyValue: () => this.unicodeRange };
  load = () => new Promise<void>((resolve, reject) => { this.status = 'loading'; files.push({ range: this.unicodeRange, arrive: () => { this.status = 'loaded'; resolve(); }, fail: () => { this.status = 'error'; reject(new Error('NetworkError')); } }); });
}
const files: { range: string; arrive: () => void; fail: () => void }[] = [];
/** Letters have the numbers 7532 (甲), 4E59 (乙), 4E19 (丙), 4E01 (丁), 620A (戊). */
const sheet = {
  cssRules: [new Face('U+20-7E, U+7532'), new Face('U+4E59')],
  deleteRule(i: number) { this.cssRules.splice(i, 1); },
  insertRule(text: string, i: number) { this.cssRules.splice(i, 0, new Face(text.replace('rule for ', ''))); },
};
const loads: { from: string; letters: string; arrive: () => void; fail: () => void }[] = [];
Object.assign(globalThis, { CSSFontFaceRule: Face });
Object.assign(page, {
  styleSheets: [{ get cssRules() { throw new Error('still loading'); } }, sheet],
  fonts: {
    [Symbol.iterator]: () => sheet.cssRules[Symbol.iterator](),
    load: (font: string, letters: string) => new Promise<void>((resolve, reject) => {
      loads.push({ from: font.includes(TYPEFACE) ? 'own' : 'slices', letters, arrive: resolve, fail: () => reject(new Error('NetworkError')) });
    }),
  },
});
const asked = (from: string) => loads.filter(load => load.from === from).map(({ letters }) => letters).join(' ');
const last = () => loads.at(-1)!;

console.log('Words our own files have:');
let isReady = false;
void loadFont('甲甲 A').then(() => { isReady = true; });
await settle();
check('are asked for in one go', asked('own') === '甲甲 A' && !isReady, asked('own'));
last().arrive();
await settle();
check('and need no slices, not even the list of them', isReady && asksForList === 0 && asked('slices') === '');
check('then comes what later screens will need, one file after the other', files.map(({ range }) => range).join('; ') === 'U+20-7E, U+7532', files.map(({ range }) => range).join('; '));
files[0].arrive();
await settle();
check('… until all are there', files.length === 2);

console.log('A file that did not arrive:');
files[1].fail();
await settle();
void loadFont('乙');
await settle();
check('is asked for again under a new rule, in the same place', sheet.cssRules.map(({ unicodeRange, status }) => `${unicodeRange} ${status}`).join('; ') === 'U+20-7E, U+7532 loaded; U+4E59 unloaded', JSON.stringify(sheet.cssRules));
last().fail();
await settle();
check('and nobody waits for it for ever', files.length === 3);
files[2].arrive();

console.log('Letters nobody could foresee:');
const bring = async (words: string) => { void loadFont(words).then(() => { isReady = true; }); await settle(); last().arrive(); await settle(); };
await bring('甲丙');
check('without the list of slices there is nothing to fetch', asksForList === 1 && asked('slices') === '');
isReady = false;
await bring('甲乙丙丁丙戊');
check('the next call asks for the list again, and for two letters at a time', asksForList === 2 && asked('slices') === '丙 丁', asked('slices'));
const [first, second] = loads.slice(-2);
first.arrive();
await settle();
check('then for the next one, and for nothing twice', asked('slices') === '丙 丁 戊' && !isReady, asked('slices'));
second.fail();
await settle();
check('nobody waits for what is lost', isReady);
last().arrive();
await settle();
await bring('甲乙丙丁戊');
check('the next words bring what is still missing', asked('slices') === '丙 丁 戊 丁' && asksForList === 2, asked('slices'));

finish();
