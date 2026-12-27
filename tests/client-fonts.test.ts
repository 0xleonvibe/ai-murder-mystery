// lib/client/fonts.ts: the words of a view get their letters ahead, from our own files first, and from the slices of the
// package little by little and once. How a browser draws them is a matter for scripts/e2e/device.mjs.
// Run: node --experimental-strip-types tests/client-fonts.test.ts

import { registerHooks } from 'node:module';

import { browserWindow, page, settle } from './client-browser.ts';

import { loadFont, startFont } from '../lib/client/fonts.ts';
import { TYPEFACE } from '../lib/typeface.ts';
import { check, finish } from './support/check.ts';

const OWN = `"${TYPEFACE}"`, PACKAGE = '"Noto Serif SC Variable"';

/** What the server was asked for, and still is to answer. */
const files: { name: string; arrive: () => Promise<void>; lose: () => Promise<void> }[] = [];
let told = 0;
/** Since the last call. */
const asked = () => files.slice(told, told = files.length).map(({ name }) => name).join(', ');

/** A rule in a stylesheet, and the file it names. */
class Face {
  status = 'unloaded';
  display = 'swap';
  /** The server is asked again only for a new rule. In WebKit a lost file may look like a new one all the same. */
  isLost = false;
  readonly family: string;
  readonly letters: string;
  private arrival = Promise.resolve();
  constructor(family: string, letters: string) { this.family = family; this.letters = letters; }

  get unicodeRange() { return [...this.letters].map(letter => `U+${letter.codePointAt(0)!.toString(16).toUpperCase()}`).join(', '); }
  get cssText() { return `${this.family}|${this.letters}`; }
  readonly style = { getPropertyValue: () => this.unicodeRange };

  fetch(): Promise<void> {
    if (this.isLost) {
      this.status = 'error';
      return Promise.reject(new Error('NetworkError'));
    }
    if (this.status === 'unloaded') {
      this.status = 'loading';
      this.arrival = new Promise((resolve, reject) => {
        files.push({
          name: `${this.family === OWN ? 'own' : 'slice'} ${this.letters}`,
          arrive: () => { this.status = 'loaded'; resolve(); return settle(); },
          lose: () => { this.status = 'error'; this.isLost = true; reject(new Error('NetworkError')); return settle(); },
        });
      });
    }
    return this.arrival;
  }
}

class Sheet {
  readonly cssRules: Face[];
  constructor(...rules: Face[]) { this.cssRules = rules; }
  deleteRule(i: number) { this.cssRules.splice(i, 1); }
  insertRule(text: string, i: number) { const [family, letters] = text.split('|'); this.cssRules.splice(i, 0, new Face(family, letters)); }
}
const ours = new Sheet(...['甲 A', '乙', '丙'].map(letters => new Face(OWN, letters))), slices = new Sheet();
const faces = () => [...ours.cssRules, ...slices.cssRules];
Object.assign(globalThis, { CSSFontFaceRule: Face });
Object.assign(page, {
  styleSheets: [{ get cssRules() { throw new Error('still loading'); } }, ours, slices],
  fonts: {
    [Symbol.iterator]: () => faces().values(),
    load: (font: string, text: string) => Promise.all(faces().filter(({ family, letters }) => font.includes(family) && [...text].some(letter => letters.includes(letter))).map(face => face.fetch())),
  },
});

/** Node cannot read a stylesheet. The list of slices is asked for in vain at first. */
let asksForList = 0;
registerHooks({
  resolve(name, context, next) {
    if (!name.endsWith('.css')) return next(name, context);
    asksForList += 1;
    if (asksForList === 1) throw new Error('NetworkError');
    slices.cssRules.push(...[...'甲乙丙丁戊己'].map(letter => new Face(PACKAGE, letter)));
    return { url: 'data:text/javascript,', format: 'module', shortCircuit: true };
  },
});

let isReady = false;
function show(text: string): Promise<void> {
  isReady = false;
  void loadFont(text).then(() => { isReady = true; });
  return settle();
}
const arrive = () => files.at(-1)!.arrive(), lose = () => files.at(-1)!.lose();

console.log('Words our own files have:');
await show('甲甲 A');
check('are asked for in one go', asked() === 'own 甲 A' && !isReady);
await arrive();
check('and need no slices, not even the list of them', isReady && asksForList === 0);
check('then comes what later screens will need, one file after the other', asked() === 'own 乙');
await arrive();
check('… until all are there', asked() === 'own 丙');

console.log('A file that does not arrive:');
await lose();
check('is asked for once more', asked() === 'own 丙');
await lose();
check('and then left alone', asked() === '');
await show('丙');
check('until there are words that need it', asked() === 'own 丙' && !isReady);
await lose();
await lose();
check('which do not wait for it for ever', isReady);
await arrive();
check('its rule is where it was', ours.cssRules.map(({ letters, status }) => `${letters} ${status}`).join(', ') === '甲 A loaded, 乙 loaded, 丙 loaded');
Object.assign(ours.cssRules[1], { status: 'unloaded', isLost: true });
asked();
await show('乙');
check('one that looks new to WebKit is found out', asked() === 'own 乙' && !isReady);
await arrive();
check('and fetched', isReady);

console.log('Letters nobody could foresee:');
await show('甲丁');
check('without the list of slices there is nothing to fetch', isReady && asksForList === 1 && asked() === '');
await show('甲乙丁丙戊丁己');
check('the next words ask for the list again, and for two slices at a time', asksForList === 2 && asked() === 'slice 丁, slice 戊', files.at(-1)!.name);
check('their letters leave a gap until they are there', slices.cssRules.every(({ display }) => display === 'block'));
const [first, second] = files.slice(-2);
await first.arrive();
check('then for the next one', asked() === 'slice 己' && !isReady);
await arrive();
await second.lose();
await lose();
check('nobody waits for what is lost', isReady);
asked();
await show('甲乙丙丁戊己');
check('the next words bring only what is still missing', asked() === 'slice 戊' && asksForList === 2);
await arrive();

console.log('The connection is back:');
const stop = startFont();
await settle();
Object.assign(ours.cssRules[2], { status: 'error', isLost: true });
browserWindow.dispatchEvent(new Event('online'));
await settle();
check('what is missing of our own files comes without being asked for', asked() === 'own 丙');
stop();

finish();
