// lib/client/back-stack.ts: what is in the address and in the browser's history after every step.
// Run: node --experimental-strip-types tests/client-nav.test.ts

import { browserWindow, page, pass } from './client-browser.ts';

import { back, closeLayer, currentAddress, exists, go, holdBackKey, openLayer, readPlace, subscribe } from '../lib/client/back-stack.ts';
import { useCaseStore } from '../lib/client/case-store.ts';
import { present, resetMoments, useMoment } from '../lib/client/moments.ts';
import { forgetTold } from '../lib/client/tips.ts';
import { check, finish } from './support/check.ts';
import { Game, inspect, start } from './support/game.ts';

/** One tab. Travelling takes a moment, and says so only when it leads somewhere. */
class Tab {
  entries: { state: unknown; url: URL }[];
  index: number;
  pushes = 0;
  constructor(...urls: string[]) {
    this.entries = urls.map(url => ({ state: null, url: new URL(url, 'http://localhost') }));
    this.index = urls.length - 1;
  }
  get state() { return this.entries[this.index].state; }
  pushState(state: unknown, _: string, url: string): void {
    this.pushes += 1;
    this.index += 1;
    this.entries.splice(this.index, Infinity, { state, url: new URL(url, 'http://localhost') });
  }
  replaceState(state: unknown, _: string, url: string): void {
    this.entries[this.index] = { state, url: new URL(url, 'http://localhost') };
  }
  go(steps: number): void {
    setTimeout(() => {
      if (!this.entries[this.index + steps]) return;
      this.index += steps;
      browserWindow.dispatchEvent(new Event('popstate'));
    }, 10);
  }
  /** The back key. */
  async press(): Promise<void> {
    this.go(-1);
    await pass(20);
  }
}
let tab = new Tab('/');
const define = (name: string, get: () => unknown) => Object.defineProperty(globalThis, name, { get, configurable: true });
define('history', () => tab);
define('location', () => tab.entries[tab.index].url);

/** Only so many steps are written within ten seconds. Every visit begins a minute after the last one. */
let skipped = 0;
const { now } = Date;
Date.now = () => now() + skipped;

/** Opens the room and lets it listen. Returns the way out. */
function open(...urls: string[]): () => void {
  skipped += 60_000;
  tab = new Tab('/', ...urls);
  return subscribe(() => {});
}
const at = () => location.hash;
const tap = () => page.dispatchEvent(new Event('click'));
const steps = () => tab.entries.map(({ url }) => url.pathname + url.search + url.hash).join(' ');

const game = new Game();
game.all(...start);
useCaseStore.setState({ view: game.view() });

console.log('steps');
{
  const leave = open('/room/ABCDE');
  go('scene', { id: 'sc_1' });
  openLayer('settings');
  check('screen and layer are in the address', at() === '#s=scene&id=sc_1&l=settings');
  await tab.press();
  check('back closes the layer', at() === '#s=scene&id=sc_1');
  await tab.press();
  check('then the screen', at() === '' && location.pathname === '/room/ABCDE');
  await tab.press();
  check('and then leaves the room', location.pathname === '/');
  leave();
}
{
  const leave = open('/room/ABCDE');
  go('talk');
  go('person', { id: 'ch_a' });
  go('person', { id: 'ch_b' });
  check('from person to person is no step', steps() === '/ /room/ABCDE /room/ABCDE#s=talk /room/ABCDE#s=person&id=ch_b', steps());
  go('file');
  go('file', { tab: 'statements' });
  check('nor is another tab', tab.entries.length === 5 && at() === '#s=file&tab=statements');
  go('file', { tab: 'statements', id: 'st_01' });
  check('from a list to an entry is one', tab.entries.length === 6);
  go('talk');
  await pass(20);
  check('a screen that is on the way is returned to', at() === '#s=talk' && tab.index === 2);
  go('map');
  await pass(20);
  check('the map is where it began', tab.index === 1);
  go('map');
  await pass(20);
  check('going where one is does nothing', tab.index === 1);
  leave();
}

console.log('layers');
{
  const leave = open('/room/ABCDE');
  go('person', { id: 'ch_a' });
  openLayer('cards');
  openLayer('cards');
  openLayer('card:ev_01');
  check('layers lie on top of each other, each once', at() === '#s=person&id=ch_a&l=cards&l=card%3Aev_01' && readPlace(at()).layers.join() === 'cards,card:ev_01');
  go('file', { id: 'ev_01' });
  await pass(20);
  check('going on closes them for good', steps().endsWith('#s=person&id=ch_a /room/ABCDE#s=file&id=ev_01') && tab.entries.length === 4);
  openLayer('one');
  openLayer('two');
  openLayer('three');
  closeLayer('two');
  await pass(20);
  check('a layer is closed together with those on top of it', at() === '#s=file&id=ev_01&l=one');
  closeLayer('two');
  closeLayer('one');
  closeLayer('one');
  await pass(40);
  check('closing one that is not open leaves the screen alone', at() === '#s=file&id=ev_01');
  openLayer('one');
  back();
  go('board');
  await pass(20);
  check('what is asked for on the way happens on arrival', at() === '#s=board' && tab.entries.length === 5);
  leave();
}

console.log('the back button on the screen');
{
  const leave = open('/room/ABCDE');
  go('talk');
  go('person', { id: 'ch_a' });
  await pass(500);
  back();
  await pass(150);
  back();
  await pass(20);
  check('a double tap is one step', at() === '#s=talk');
  await pass(500);
  back();
  await pass(500);
  back();
  await pass(20);
  check('it leads to the map and not out of the room', at() === '' && tab.index === 1);
  leave();
}

console.log('links');
{
  const leave = open('/room/ABCDE?from=mail#s=person&id=ch_a&l=cards');
  check('nothing is touched before the first tap', tab.entries.length === 2 && tab.state === null);
  tap();
  check('then the way back is laid', steps() === '/ /room/ABCDE?from=mail /room/ABCDE?from=mail#s=person&id=ch_a /room/ABCDE?from=mail#s=person&id=ch_a&l=cards', steps());
  tap();
  check('once', tab.entries.length === 4);
  await tab.press();
  await tab.press();
  check('and leads to the map, with the query as it was', at() === '' && location.search === '?from=mail');
  leave();
}
{
  const leave = open('/room/ABCDE#s=file');
  await pass(500);
  back();
  await pass(20);
  check('a back button on the screen works from a link too', at() === '' && tab.index === 1);
  leave();
}
{
  const leave = open('/room/ABCDE#s=person&id=ch_a&l=cards');
  closeLayer('cards');
  check('a layer that is closed without a tap leaves its screen above the map', steps() === '/ /room/ABCDE /room/ABCDE#s=person&id=ch_a' && tab.index === 2, steps());
  leave();
}
{
  const leave = open('/room/ABCDE');
  go('scene', { id: 'sc_1' });
  openLayer('settings');
  const { url } = tab.entries[tab.index];
  closeLayer('settings');
  await pass(20);
  tab.entries[tab.index].url = url;
  check('an address that Next has written late does not bring back a layer', currentAddress() === '#s=scene&id=sc_1');
  closeLayer('settings');
  await pass(20);
  check('nor take the player further than asked', tab.index === 2);
  leave();
}
{
  const view = game.view();
  const known = (hash: string) => exists(readPlace(hash), view);
  check('open places and people are found', known('#s=scene&id=sc_1') && known('#s=person&id=ch_a'));
  check('locked and unknown ones are not', !known('#s=scene&id=sc_3') && !known('#s=scene&id=sc_99') && !known('#s=person&id=sc_1'));
  check('nonsense is the map', readPlace('#s=nowhere').screen === 'map' && readPlace('#s=scene').screen === 'map');
  check('an unknown tab is no tab', JSON.stringify(readPlace('#s=file&tab=spoilers').params) === '{}');
}

console.log('stages');
{
  const leave = open('/room/ABCDE');
  go('file');
  openLayer('settings');
  useCaseStore.setState({ view: { ...game.view(), stage: 'interlude' } });
  await pass(20);
  check('a new stage starts at the map', at() === '' && tab.index === 1);
  useCaseStore.setState({ view: { ...game.view(), rev: 5, stage: 'interlude' } });
  go('help');
  check('other changes leave the player alone', at() === '#s=help');
  leave();
  tab = new Tab('/', '/#s=file');
  tap();
  check('after leaving, taps elsewhere change nothing', tab.entries.length === 2);
  useCaseStore.setState({ view: game.view() });
}
{
  const leave = open('/room/ABCDE#s=scene&id=sc_1&l=settings');
  useCaseStore.setState({ view: { ...game.view(), stage: 'interlude' } });
  // To put the way back there first and then take it would be a race with Next, which writes the address again.
  check('also where nobody has tapped yet, without a detour', steps() === '/ /room/ABCDE' && tab.index === 1, steps());
  leave();
  useCaseStore.setState({ view: game.view() });
}
{
  const leave = open('/room/ABCDE');
  tab = new Tab('/room/ABCDE');
  tab.replaceState({ trail: ['', '#s=file'] }, '', '/room/ABCDE#s=file');
  await pass(500);
  back();
  go('talk');
  await pass(900);
  check('a browser that does not go back', at() === '#s=file');
  await pass(200);
  check('holds nobody up for more than a second', at() === '#s=talk');
  leave();
}

console.log('while something is played');
{
  resetMoments(() => null);
  const playing = () => useMoment.getState().moment?.kind;
  // Every one of these brings a tip, and a device is told each tip once.
  const find = () => {
    forgetTold();
    void present({
      id: 'o1', action: inspect('hs_101'), result: 'ok', lines: [], unlockedScenes: [], tip: { key: 'first_evidence', text: '……' },
      gained: [{ id: 'ev_01', kind: 'evidence', title: '信', brief: '' }],
    });
  };
  const leave = open('/room/ABCDE');
  go('scene', { id: 'sc_1' });
  find();
  await tab.press();
  check('the back key ends that', playing() === 'tip' && currentAddress() === '#s=scene&id=sc_1');
  await pass(20);
  await tab.press();
  check('one thing after the other', playing() === undefined && currentAddress() === '#s=scene&id=sc_1' && tab.index === 2);
  await tab.press();
  check('and then leads back as ever', currentAddress() === '' && tab.index === 1);

  find();
  useMoment.getState().skip();
  await pass(20);
  check('what has ended by itself leaves no step behind', tab.index === 1);

  go('scene', { id: 'sc_1' });
  find();
  go('file');
  await pass(20);
  check('a step to another screen can be taken meanwhile', currentAddress() === '#s=file' && playing() === 'cards');
  await tab.press();
  await pass(20);
  await tab.press();
  check('and what is played still comes first', currentAddress() === '#s=file' && playing() === undefined && tab.index === 3, `${tab.index} ${steps()}`);

  find();
  back();
  await pass(40);
  check('the back button on the screen means the screen', currentAddress() === '#s=scene&id=sc_1' && playing() === 'cards');
  go('map');
  await pass(40);
  useMoment.getState().skip();
  await pass(20);
  check('all of it ends at the map', currentAddress() === '' && tab.index === 1);
  leave();
}

console.log('while somebody speaks on the screen');
{
  const leave = open('/room/ABCDE');
  go('talk');
  go('person', { id: 'ch_a' });
  openLayer('topics');
  let sentences = 3;
  const release = holdBackKey(() => { if (!(sentences -= 1)) release(); });
  const place = () => `${currentAddress()} ${sentences}`;
  await tab.press();
  check('the back key goes on with that', place() === '#s=person&id=ch_a&l=topics 2');
  await pass(20);
  await tab.press();
  await pass(20);
  await tab.press();
  await pass(20);
  check('sentence by sentence, and leaves the screen and its layer alone', place() === '#s=person&id=ch_a&l=topics 0' && tab.index === 4, `${tab.index} ${place()}`);
  await tab.press();
  check('then it closes the layer', currentAddress() === '#s=person&id=ch_a' && tab.index === 3);

  holdBackKey(() => go('talk'));
  await tab.press();
  await pass(40);
  check('it can also lead to another screen', currentAddress() === '#s=talk' && steps() === '/ /room/ABCDE /room/ABCDE#s=talk /room/ABCDE#s=talk', steps());
  leave();
}
{
  const leave = open('/room/ABCDE');
  go('person', { id: 'ch_a' });
  let isAnswered = false;
  const release = holdBackKey(() => { isAnswered = true; });
  resetMoments(() => null);
  forgetTold();
  void present({ id: 'o2', action: inspect('hs_101'), result: 'ok', lines: [], unlockedScenes: [], tip: { key: 'first_evidence', text: '……' }, gained: [] });
  await tab.press();
  check('what is played on top of it comes first', useMoment.getState().moment === null && !isAnswered);
  await pass(20);
  release();
  await pass(20);
  check('both share one step', currentAddress() === '#s=person&id=ch_a' && tab.index === 2, `${tab.index} ${steps()}`);
  leave();
}
{
  const leave = open('/room/ABCDE#s=person&id=ch_a');
  const release = holdBackKey(() => {});
  check('without a tap nothing is laid', tab.entries.length === 2);
  tap();
  await tab.press();
  await pass(20);
  check('from the first tap on it holds', currentAddress() === '#s=person&id=ch_a' && tab.index === 3, `${tab.index} ${steps()}`);
  leave();
  // The page is loaded again: the history is still there, and nobody speaks any more.
  release();
  const leaveAgain = subscribe(() => {});
  await pass(20);
  check('a page that is loaded again in the middle of it drops the step', currentAddress() === '#s=person&id=ch_a' && tab.index === 2, `${tab.index} ${steps()}`);
  leaveAgain();
}

console.log('in a great hurry');
{
  const leave = open('/room/ABCDE');
  go('person', { id: 'ch_a' });
  const before = tab.pushes;
  const speak = async () => { const release = holdBackKey(() => {}); await pass(12); release(); await pass(12); };
  for (let i = 0; i < 40; i += 1) await speak();
  check('Safari is not asked for more steps than it allows', tab.pushes - before < 25, String(tab.pushes - before));
  check('and nothing is out of place', currentAddress() === '#s=person&id=ch_a' && tab.index === 2, `${tab.index} ${steps()}`);
  skipped += 11_000;
  const release = holdBackKey(() => {});
  check('a moment later the back key is held again', tab.index === 3, String(tab.index));
  release();
  await pass(20);
  leave();
}

finish();
