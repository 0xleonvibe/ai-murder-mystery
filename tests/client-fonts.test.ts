// lib/client/fonts.ts: what the words of a view need is fetched ahead, little by little and once. The stylesheet and lost
// slices need a real browser: scripts/e2e/device.mjs.
// Run: node --experimental-strip-types tests/client-fonts.test.ts

import { registerHooks } from 'node:module';

import { page, settle } from './client-browser.ts';

import { loadFont } from '../lib/client/fonts.ts';
import { check, finish } from './support/check.ts';

/** Node cannot read a stylesheet. This one is asked for in vain at first. */
let asksForStylesheet = 0;
registerHooks({
  resolve(name, context, next) {
    if (!name.endsWith('.css')) return next(name, context);
    asksForStylesheet += 1;
    if (asksForStylesheet === 1) throw new Error('NetworkError');
    return { url: 'data:text/javascript,', format: 'module', shortCircuit: true };
  },
});

const loads: { letter: string; arrive: () => void; fail: () => void }[] = [];
const load = (_face: string, letter: string) => new Promise<void>((resolve, reject) => {
  loads.push({ letter, arrive: resolve, fail: () => reject(new Error('NetworkError')) });
});
Object.assign(page, { fonts: Object.assign([], { load }), querySelectorAll: () => [] });
const asked = () => loads.map(({ letter }) => letter).join('');

await loadFont('甲');
check('without the list of slices there is nothing to fetch', asked() === '');
await loadFont('');
check('the next call asks for the list again', asksForStylesheet === 2, String(asksForStylesheet));
check('no words, nothing to fetch', asked() === '');

let isReady = false;
void loadFont('甲乙甲丙丁').then(() => { isReady = true; });
await settle();
check('two at a time, and the list only once', asked() === '甲乙' && asksForStylesheet === 2, asked());
loads[0].arrive();
await settle();
check('then the next one, and nothing twice', asked() === '甲乙丙' && !isReady, asked());
loads[1].fail();
await settle();
check('nobody waits for what is lost', isReady);
loads[2].arrive();
await settle();
check('but everything else still comes', asked() === '甲乙丙丁', asked());
loads[3].arrive();
await settle();
void loadFont('甲乙丙丁戊');
await settle();
check('the next words bring what is still missing', asked() === '甲乙丙丁乙戊', asked());

finish();
