// Two questions about many screens, answered by comparing every element.
//
// Has a change to the styles changed anything that can be seen? Writes down all computed styles, and compares them later.
//   node scripts/dev/styles.mjs w17 save before      … change something …      node scripts/dev/styles.mjs w17 compare before
//
// Does a tablet or phone that is turned show the same as one that was opened that way? Lists what is more than 1 px off.
//   node scripts/dev/styles.mjs w17 turn
//
//   --only busy#s=board,classic   the screens whose names contain one of these (names: see SCREENS)
//   --sizes ipad-h,phone-v        default: ipad-h,ipad-v,phone-v,phone-h. For `turn` in pairs: from, to, from, to
//   --engines chrome              default: chrome,webkit
//   --case storm-mansion          the case that is played, default storm-mansion
//
// Needs `node scripts/dev/serve.mjs w17 MM_WORDLESS=1` running. `compare` opens the same rooms again, so nobody should have
// played on in them. Everything is read at rest, with reduced motion. Prints each kind of difference once, says how often it
// was found and where, and ends with 1 if there is any. What only has another size because something above it has changed
// is counted, not listed.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

import { eachBrowser, open, settle, SIZES } from './browser.mjs';
import { isSlot, portOf } from './slots.mjs';

/** What is opened at each moment of seed.ts. `*` is the first place, or person, that has been visited. */
const SCREENS = {
  home: [''],
  stage: ['tear'], // of the performances at /dev/stage
  lobby: [''],
  prologue: [''],
  act1: ['s=map', 's=talk'],
  busy: [
    's=map', 's=map&l=settings', 's=scene&id=*', 's=talk', 's=person&id=*', 's=person&id=*&l=record', 's=board', 's=help',
    's=file&tab=evidence', 's=file&tab=statements', 's=file&tab=people', 's=file&tab=timeline',
  ],
  act1done: ['s=map', 's=board'],
  interlude: [''],
  act2done: ['s=map', 's=talk', 's=board', 's=file&tab=evidence', 's=file&tab=statements', 's=file&tab=people'],
  accusation: [''],
  showdown: [''],
  lastlife: [''],
  perfect: [''],
  revealed: [''],
  cold: [''],
  'classic-lobby': [''],
  'classic-reading': [''],
  'classic-investigation_1': ['', 's=board', 's=help', 's=file&tab=evidence', 's=file&tab=people', 's=file&tab=statements', 's=file&tab=timeline'],
  'classic-discussion_1': ['', 's=talk'],
  'classic-voting': [''],
  'classic-reveal': ['', 's=file&tab=people'],
};

const [slot, task, ...rest] = process.argv.slice(2), name = task === 'turn' ? 'turn' : rest[0];
if (!isSlot(slot) || !['save', 'compare', 'turn'].includes(task) || !name) {
  console.error('usage: styles.mjs wN save|compare <name>, or wN turn [--only board,talk] [--sizes ipad-h,phone-v] [--engines chrome,webkit] [--case <caseId>]');
  process.exit(2);
}
const option = (key, fallback) => (rest.includes(key) ? rest[rest.indexOf(key) + 1] : fallback);
const ROOT = path.resolve(import.meta.dirname, '../..'), folder = path.join(ROOT, '.asset-runs/styles', slot, name);
const base = `http://localhost:${portOf(slot)}`;
const only = option('--only')?.split(',');
let screens = Object.entries(SCREENS).flatMap(([moment, addresses]) => addresses.map(address => ({ moment, address, name: address ? `${moment}#${address}` : moment })))
  .filter(screen => !only || only.some(part => screen.name.includes(part)));

// ───────────────────────── rooms ─────────────────────────

const register = path.join(folder, 'rooms.json');
const rooms = task === 'compare' ? JSON.parse(fs.readFileSync(register, 'utf8')) : {};

/** Address and session of a room at this moment, and the ids that stand for `*`. */
async function roomAt(moment) {
  if (moment === 'home') return { url: `${base}/` };
  if (moment === 'stage') return { url: `${base}/dev/stage` };
  const seed = [`${ROOT}/scripts/dev/seed.ts`, slot, moment, path.join(folder, `${moment}.json`), '--case', option('--case', 'storm-mansion')];
  const [url, state] = (await promisify(execFile)(process.execPath, ['--no-warnings', ...seed])).stdout.trim().split('\n').slice(-2);
  const { roomId } = await (await fetch(`${base}/api/room/resolve/${url.split('/').at(-1)}`)).json();
  const cookie = JSON.parse(fs.readFileSync(state, 'utf8')).cookies.map(({ name: key, value }) => `${key}=${value}`).join('; ');
  const view = await (await fetch(`${base}/api/room/${roomId}/state`, { headers: { cookie } })).json();
  return { url, state, scene: view.scenes?.find(({ visited }) => visited)?.id, person: view.suspects?.find(({ met }) => met)?.id };
}

if (task !== 'compare') {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  for (const moment of new Set(screens.map(screen => screen.moment))) {
    // Not every case has every moment.
    rooms[moment] = await roomAt(moment).catch(error => console.log(`left out: ${moment}, ${String(error.stderr ?? error).split('\n')[0]}`));
  }
  fs.writeFileSync(register, JSON.stringify(rooms));
}
screens = screens.filter(({ moment }) => rooms[moment]);

function addressOf({ moment, address }) {
  const { url, scene, person } = rooms[moment];
  if (moment === 'stage') return `${url}?act=${address}&bare`;
  return url + (address && `#${address.replace('*', address.startsWith('s=scene') ? scene : person)}`);
}

// ───────────────────────── reading ─────────────────────────

/** Runs in the page: every element in its order, with its computed style and those of ::before and ::after. */
function read() {
  // Without variables, which show in what uses them, and without the logical properties, which say the same again.
  const names = [...getComputedStyle(document.body)].filter(name => !/^--|(^|-)(inline|block)(-|$)/.test(name));
  const values = [], known = new Map();
  const numberOf = value => {
    if (!known.has(value)) known.set(value, values.push(value) - 1);
    return known.get(value);
  };
  const styleOf = (element, part) => {
    const style = getComputedStyle(element, part);
    return part && style.content === 'none' ? null : names.map(name => numberOf(style.getPropertyValue(name)));
  };
  const nodeOf = element => ({
    is: element.tagName.toLowerCase() + [...element.classList].filter(word => /^[\w-]+$/.test(word)).map(word => `.${word}`).join(''),
    style: [styleOf(element), styleOf(element, '::before'), styleOf(element, '::after')],
    inside: [...element.children].filter(child => !/^(script|style|template|nextjs-portal)$/i.test(child.tagName)).map(nodeOf),
  });
  return { names, values, body: nodeOf(document.body) };
}

const TRIES = 12;

/** Time has passed, and has been seen to: a browser on a busy machine may draw nothing for seconds. */
async function letPass(page) {
  await page.waitForTimeout(350);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
}

/** Read until twice the same, so that nothing is still on its way. What never comes to rest is left out. */
async function readAtRest(page) {
  let last = await page.evaluate(read), restless;
  for (let i = 0; i < TRIES; i++) {
    await letPass(page);
    const now = await page.evaluate(read);
    restless = compare(last, now);
    last = now;
    if (!restless.length) break;
  }
  for (const { style, property } of restless) if (style) style[last.names.indexOf(property)] = null;
  return last;
}

// ───────────────────────── comparing ─────────────────────────

const PARTS = ['', '::before', '::after'];
/** What the browser works out from the size of something else. */
const SIZE = /^(width|height|top|right|bottom|left|(transform|perspective)-origin|grid-template-(rows|columns))$/;

/** Every difference between two readings. `follows`: only a size, and something around or inside it has changed as well. */
function compare(before, after) {
  if (before.names.length !== after.names.length) throw new Error('saved with another version of the browser');
  const found = [];

  /** Returns whether anything but a size is different in there. */
  function visit(one, two, parent, isBelowChange) {
    const what = `${parent} > ${(one ?? two).is}`;
    if (!one || !two) return Boolean(found.push({ what, change: one ? 'has gone' : 'is new' }));
    const own = [];
    PARTS.forEach((part, i) => {
      const [was, is] = [one.style[i], two.style[i]];
      if (!was !== !is) own.push({ what: what + part, change: was ? 'has gone' : 'is new' });
      if (!was || !is) return;
      before.names.forEach((property, n) => {
        if (was[n] === null || is[n] === null || before.values[was[n]] === after.values[is[n]]) return;
        own.push({ what: what + part, change: `${property}: ${before.values[was[n]].slice(0, 90)} -> ${after.values[is[n]].slice(0, 90)}`, isSize: SIZE.test(property), style: is, property });
      });
    });
    const name = one.is.split('.').slice(0, 3).join('.');
    const hasCauseInside = pairs(one.inside, two.inside).map(([x, y]) => visit(x, y, name, isBelowChange || own.length > 0)).some(Boolean);
    const hasCause = own.some(({ isSize }) => !isSize);
    for (const difference of own) found.push({ ...difference, follows: difference.isSize && (hasCause || hasCauseInside || isBelowChange) });
    return hasCause || hasCauseInside;
  }
  visit(before.body, after.body, 'html', false);
  return found;
}

/** The children of two elements side by side. If there are not as many as before, those of the same name in their order. */
function pairs(before, after) {
  if (before.length === after.length) return before.map((node, i) => [node, after[i]]);
  const all = [];
  let next = 0;
  for (const node of before) {
    const at = after.findIndex(({ is }, i) => i >= next && is === node.is);
    if (at >= 0) while (next < at) all.push([undefined, after[next++]]);
    all.push([node, at < 0 ? undefined : after[next++]]);
  }
  return [...all, ...after.slice(next).map(node => [undefined, node])];
}

// ───────────────────────── turning ─────────────────────────

/** Runs in the page: where every element is, in px. */
function readPlaces() {
  const nodeOf = element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return {
      is: element.tagName.toLowerCase() + [...element.classList].filter(word => /^[\w-]+$/.test(word)).map(word => `.${word}`).join(''),
      place: [x, y, width, height],
      inside: [...element.children].filter(child => !/^(script|style|template|nextjs-portal)$/i.test(child.tagName)).map(nodeOf),
    };
  };
  return nodeOf(document.body);
}

/** The outermost elements that lie somewhere else, or that only one of the two has. */
function displaced(meant, is, parent = 'html') {
  const what = `${parent} > ${(meant ?? is).is}`, name = (meant ?? is).is.split('.').slice(0, 3).join('.');
  if (!meant || !is) return [{ what, change: meant ? 'has gone' : 'is new' }];
  const off = is.place.map((value, i) => Math.round(value - meant.place[i]));
  if (off.some(px => Math.abs(px) > 1)) return [{ what, change: `x, y, width, height off by ${off.join(', ')}` }];
  return pairs(meant.inside, is.inside).flatMap(([one, two]) => displaced(one, two, name));
}

async function placesAtRest(page) {
  let last = await page.evaluate(readPlaces);
  for (let i = 0; i < TRIES; i++) {
    await letPass(page);
    const now = await page.evaluate(readPlaces);
    if (!displaced(last, now).length) return now;
    last = now;
  }
  return last;
}

async function turnTo(page, size) {
  const [width, height] = SIZES[size];
  await page.setViewportSize({ width, height });
  await letPass(page);
  return placesAtRest(page);
}

// ───────────────────────── all of them ─────────────────────────

const groups = new Map();
let count = 0, sizes = 0;

function note(where, { what, change }) {
  const key = `${what} | ${change}`, group = groups.get(key) ?? groups.set(key, { times: 0, where: new Set() }).get(key);
  group.times++;
  group.where.add(where);
}

async function openAtRest(browser, size, screen) {
  const opened = await open(browser, size, { url: addressOf(screen), state: rooms[screen.moment].state, reducedMotion: 'reduce' });
  await settle(opened.page, 600);
  const lamp = opened.page.getByRole('button', { name: '点灯' });
  if (await lamp.isVisible()) await lamp.tap();
  // A performance is at rest when it is over.
  if (screen.moment === 'stage') await opened.page.getByRole('button', { name: '继续' }).waitFor();
  return opened;
}

async function visit(browser, engine, size, screen) {
  const file = path.join(folder, `${engine}-${size}-${screen.name.replace(/[^\w-]+/g, '_')}.json.gz`);
  if (task === 'compare' && !fs.existsSync(file)) return;
  const { page, close } = await openAtRest(browser, size, screen);
  try {
    const now = await readAtRest(page);
    count++;
    if (task === 'save') return void fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(now)));
    for (const difference of compare(JSON.parse(zlib.gunzipSync(fs.readFileSync(file))), now)) {
      if (difference.follows) sizes++;
      else note(`${engine} ${size} ${screen.name}`, difference);
    }
  } finally {
    await close();
  }
}

/** One is turned and turned back, another comes the other way. */
async function turn(browser, engine, from, to, screen) {
  const [first, second] = await Promise.all([from, to].map(size => openAtRest(browser, size, screen)));
  try {
    const [before, meant] = await Promise.all([first, second].map(({ page }) => placesAtRest(page)));
    count++;
    for (const difference of displaced(meant, await turnTo(first.page, to))) note(`${engine} ${from} to ${to} ${screen.name}`, difference);
    for (const difference of displaced(before, await turnTo(first.page, from))) note(`${engine} ${from} and back ${screen.name}`, difference);
    for (const difference of displaced(before, await turnTo(second.page, from))) note(`${engine} ${to} to ${from} ${screen.name}`, difference);
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
}

const wanted = option('--sizes', 'ipad-h,ipad-v,phone-v,phone-h').split(',');
await eachBrowser(option('--engines', 'chrome,webkit').split(','), async (browser, engine) => {
  for (const screen of screens) {
    if (task === 'turn') for (let i = 0; i < wanted.length; i += 2) await turn(browser, engine, wanted[i], wanted[i + 1], screen);
    else for (const size of wanted) await visit(browser, engine, size, screen);
  }
});

console.log(`${count} screens ${{ save: `written to ${path.relative(ROOT, folder).replaceAll('\\', '/')}`, compare: 'compared', turn: 'turned' }[task]}`);
if (task !== 'save') {
  for (const [key, { times, where }] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const [first, ...others] = where;
    console.log(`${key}   ${times}x: ${first}${others.length ? ` and ${others.length} more` : ''}`);
  }
  console.log(`${groups.size} kinds of difference${sizes ? `, ${sizes} sizes that follow from them` : ''}`);
  process.exitCode = groups.size ? 1 : 0;
}
