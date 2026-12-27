// Somebody with a tablet or a phone who plays the way people do, and what a person would stumble over: a control that lies
// under something else, is too small or off the screen, a touch without an answer, words that are cut off, a layer that does
// not go away, a page that scrolls, an error, a dead end. play.mjs plays the detective mode like this and classic.mjs the
// classic one. Both take the same options:
//
//   node scripts/e2e/play.mjs w13 [caseId] [--prod]
//   …with fewer of them: --sizes ipad-h,phone-v  --engines chrome  --parts whole,reload
//   …with more memory: --at-once 6 (so many browsers at the same time)
//   …to look into a problem: --from 28, --from VOTING (what comes before is played without a browser)
//                            --verbose (prints every touch)  --album (keeps a picture of every move)
//
// They play on the server that runs in this slot. If there is none, and always with --prod, they start one and stop it
// again. To keep one: node scripts/dev/serve.mjs w13 --prod MM_WORDLESS=1 MM_FAKE_LLM=slow (--of w8 instead of --prod takes
// what w8 has built, and little memory).
// The pages are opened at the address of this computer on the home network, as a tablet does it. Browsers do not trust such
// an address, and the game has to do without a clipboard, sharing and an offline copy. --localhost is the trusted one.
// Real cases are only played without their words, and no question may reach a real model.
//
// Prints ids, numbers and names of controls, never authored text. A problem is told once in every run, with a picture in
// .asset-runs/screens/robot/, and the run goes on as long as there is a way.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { homeOrigins } from '../../lib/room/home-network.mjs';
import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { SIZES, launch, open } from '../dev/browser.mjs';
import { caseFile, isWordless } from '../dev/room.ts';
import { senses } from './senses.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PICTURES = path.join(ROOT, '.asset-runs/screens/robot');

/** A fingertip, in CSS px, less one for fractions of a pixel. */
const FINGER_PX = 43;
/** So soon the picture has to answer a touch. */
const ANSWER_MS = 300;
/** Longer between two frames, before anybody has touched anything: the machine is busy, and a late answer proves nothing. */
const BUSY_FRAME_MS = 50;
/** Nobody touches what has only just appeared, and the game does not listen before. */
export const LOOK_MS = 500;
/** For so long after the last line the game takes a touch for one too many. */
const PAUSE_MS = 400;
/** A control that has not turned up by now is not going to. */
export const PATIENCE_MS = 15_000;
/** Whoever has pressed Tab so often has given up. */
const MOST_TABS = 80;

/** What is on its way out, or covered by something else, is `inert`. */
const IN_USE = ':not([inert], [inert] *)';

// ───────────────────────── the command line ─────────────────────────

const { values, positionals: [slot = '', caseId = miniCase.id] } = parseArgs({
  allowPositionals: true,
  options: {
    sizes: { type: 'string' },
    engines: { type: 'string', default: 'chrome,webkit' },
    parts: { type: 'string' },
    from: { type: 'string' },
    'at-once': { type: 'string', default: '2' },
    prod: { type: 'boolean', default: false },
    localhost: { type: 'boolean', default: false },
    album: { type: 'boolean', default: false },
    verbose: { type: 'boolean', default: false },
  },
});
const script = path.basename(process.argv[1], '.mjs');

/** For a command line that asks for something there is not. */
function explain(problem) {
  console.error(`${problem}\nusage: ${script}.mjs wN [caseId] [--prod] [--localhost] [--sizes a,b] [--engines chrome,webkit] [--parts a,b] [--at-once N] [--from …] [--verbose] [--album]`);
  process.exit(2);
}
if (!/^w\d{1,2}$/.test(slot)) explain('Which slot? w1…w20');

const port = 4100 + Number(slot.slice(1)), local = `http://localhost:${port}`;
/** Where the game is opened. */
const base = (!values.localhost && (await homeOrigins(port))[0]) || local;
/** The case as it was written, with the solution. */
const file = caseFile(caseId);
/** Where to begin, if not at the beginning. */
const { from } = values;
export { base, file, from, slot };

// ───────────────────────── small things ─────────────────────────

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function until(isThere, what, patience = PATIENCE_MS) {
  for (const end = Date.now() + patience; !await isThere(); await sleep(50)) if (Date.now() > end) throw new Error(`${what} has not come`);
}
export const indexOf = (list, wanted) => list.findIndex(({ id }) => id === wanted);
/** Without what Playwright has tried, which can hold authored text, and without the way the error has come. */
const reasonOf = ({ message }) => [message.split('\n')[0].replace(/^(\w+\.\w+: )+/, ''), message.match(/waiting for locator\('([^']*)'\)/)?.[1]].filter(Boolean).join(' ').replaceAll(IN_USE, '');
/** What the views of both modes say of their room, in the words of the classic one. */
const roomOf = view => view.room ?? { id: view.roomId, code: view.code, rev: view.rev, currentPhase: view.stage };
/** For a picture, on any system. */
const fileNameOf = name => name.replace(/[^\p{L}\p{N}_]+/gu, '-');
/** Of a room that was prepared without a browser. */
export const codeOf = ({ url }) => new URL(url).pathname.split('/').at(-1);

// ───────────────────────── one person with a tablet or a phone ─────────────────────────

/** A finger that stays on the glass. Playwright's own can only tap: Chrome's debugger can move one, for WebKit it has to be a mouse. */
async function fingerOn(page, engine) {
  if (engine === 'webkit') {
    return { down: async at => { await page.mouse.move(...at); await page.mouse.down(); }, move: at => page.mouse.move(...at), up: () => page.mouse.up() };
  }
  const debug = await page.context().newCDPSession(page);
  const send = type => (...points) => debug.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  return { down: send('touchStart'), move: send('touchMove'), up: () => send('touchEnd')() };
}

/** Every way out of a layer that a finger knows. */
const WAYS_OUT = {
  'its key': player => player.press(player.find('.layer-head button'), '关闭'),
  'a touch beside it': player => player.press(player.find('.layer-scrim'), 'the dark beside a layer', { anywhere: true }),
  async 'a pull at its title'(player) {
    const { x, y } = await player.aim(player.find('.layer-head h2'), 'the title of a layer', { family: '.layer-head' });
    const isBelow = await player.find('.layer').getAttribute('data-side') === 'bottom';
    await player.drag([x, y], isBelow ? [x, y + 200] : [x + 200, y]);
  },
  'the back key': player => player.page.evaluate(() => history.back()),
};

/** What holds in both modes. Whoever plays one of them extends this by its screens and its moves. */
export class Player {
  /**
   * What plays on top of a screen, topmost first, and what a person touches to get on: `[scene, control, family]`. Without
   * a control it passes by itself. `family`: any place in there will do.
   */
  interludes = [];
  /** What has to be on the screen as often as in the view: `[its home, one of it, (view, id of the screen) => all of them]`. */
  lists = [];
  /** What tells a screen apart from the others: a selector. */
  signs = '';
  /** By name: what a finger does to get to every screen there is now. */
  screens = {};

  /** The newest view the page has received, and the list on the front page. */
  view = null;
  cases = [];
  /** By what is wrong: where that was, how often, and its picture. */
  problems = new Map();
  /** Of every touch: on what, how long the picture took to answer, and whether the machine was busy. */
  answers = [];
  /** Of every move: how many touches, swipes and ms it took. */
  moves = [];
  /** Of everything that has played on top of a screen: the same. */
  shown = [];
  /** The sorts of screens that have been looked over. */
  surveyed = new Set();
  touches = 0;
  swipes = 0;
  tabs = 0;
  pictures = 0;
  start = Date.now();

  /** `byKeys`: has a keyboard and nothing else. */
  static async open(browser, { name, engine, size, byKeys }) {
    const { context, page, problems } = await open(browser, size);
    page.setDefaultTimeout(PATIENCE_MS);
    // The limits per address would otherwise count all of them as one player.
    await context.setExtraHTTPHeaders({ 'x-forwarded-for': randomUUID() });
    await context.addInitScript(senses);
    const player = Object.assign(new this(), { name, engine, byKeys, context, page, errors: problems, finger: await fingerOn(page, engine) });
    page.on('response', response => void player.read(response).catch(() => {}));
    page.on('requestfailed', request => {
      const { errorText } = request.failure();
      if (!/ABORTED|cancell?ed/i.test(errorText)) problems.push(`failed: ${new URL(request.url()).pathname} ${errorText}`);
    });
    return player;
  }

  async read(response) {
    const { pathname } = new URL(response.url());
    if (pathname === '/api/cases') this.cases = await response.json();
    if (/^\/api\/room\/[^/]+\/state$/.test(pathname)) this.know(await response.json());
  }
  know(view) {
    const known = this.view && roomOf(this.view), { id, rev } = roomOf(view);
    if (known?.id !== id || known.rev <= rev) this.view = view;
  }
  /** From the server itself. The page can be ahead of the last view it has fetched: what somebody says arrives by itself. */
  async askAgain() {
    const response = this.view && await this.context.request.get(`${base}/api/room/${roomOf(this.view).id}/state`);
    if (response?.ok()) this.know(await response.json());
  }

  /** The open screen, as it is written in the address. */
  get place() {
    const query = new URLSearchParams(new URL(this.page.url()).hash.slice(1));
    return { screen: query.get('s') ?? 'map', id: query.get('id'), layers: query.getAll('l') };
  }
  isAt(screen, id = this.place.id) {
    return this.place.screen === screen && this.place.id === id && !this.place.layers.length;
  }

  // ── what is wrong ──

  /** `detail`: what may be different the next time. */
  async problem(what, detail = '') {
    const known = this.problems.get(what);
    if (known) {
      known.times += 1;
      return;
    }
    const { pathname, hash } = new URL(this.page.url());
    const where = pathname === '/' ? 'home' : `${this.view && roomOf(this.view).currentPhase} ${hash}`.trim();
    const picture = path.join(PICTURES, `${fileNameOf(this.name)}-${String(this.problems.size + 1).padStart(2, '0')}.png`);
    this.problems.set(what, { where, picture, times: 1 });
    console.log(`  ✗ ${this.name}, ${where}: ${what} ${detail} [${path.basename(picture)}]`);
    await this.page.screenshot({ path: picture }).catch(() => {});
  }

  /** Errors that the page has reported since the last time. Safari calls it one when a size is only told in the next frame. */
  async listen() {
    for (const error of new Set(this.errors.splice(0))) if (!error.includes('ResizeObserver loop')) await this.problem(error.replace(/[\da-f-]{36}/, '…'));
  }

  /**
   * Looks the whole screen over, as soon as there is something on it that was not there before: what is out of reach or too
   * small, although this case does not lead there, and what cannot be read. It counts if it is still so a moment later.
   * `scene`: only what plays on top of it.
   */
  async survey(scene) {
    const lists = () => this.lists.map(([home, item, all]) => [home, item, scene || !this.view ? null : all(this.view, this.place.id)?.length]).filter(([,, length]) => length !== null && length !== undefined);
    const { sorts, hasGap } = await this.page.evaluate(([all, scene]) => robot.glance(all, scene), [lists(), scene]).catch(() => ({ sorts: '' }));
    if (!sorts || (this.surveyed.has(sorts) && !hasGap)) return;
    this.surveyed.add(sorts);
    const look = async () => new Map(await this.page.evaluate(([finger, all, scene]) => robot.survey(finger, all, scene), [FINGER_PX, lists(), scene]).catch(() => []));
    const before = await look();
    if (!before.size) return;
    await sleep(LOOK_MS);
    await this.rest();
    if (hasGap) await this.askAgain();
    for (const [what, detail] of await look()) if (before.has(what)) await this.problem(what, detail);
  }

  // ── the finger ──

  /** On the open screen, or on what lies over it. */
  find(selector, options) {
    return this.page.locator(selector + IN_USE, options);
  }
  stub(label) {
    return this.find('.stub', { hasText: label });
  }
  ink(label) {
    return this.find('.ink-button', { hasText: label });
  }
  /** Of a list whose order is up to the screen: the one with this text from the view. */
  withText(selector, text) {
    return this.find(selector).filter({ has: this.page.getByText(text, { exact: true }) });
  }

  /** Swipes until it is in view. `isCovered`: until it lies in the middle, away from what is at the edge. */
  async reveal(target, name, { wait = PATIENCE_MS, isCovered = false } = {}) {
    let isStuck = false, before = null;
    for (let tries = 0; tries < 40; tries += 1) {
      const way = await target.evaluate((element, covered) => robot.wayTo(element, covered), isCovered, { timeout: wait });
      if (!way) return;
      isStuck ||= before !== null && Math.hypot(way.by[0] - before[0], way.by[1] - before[1]) < 2;
      if (isStuck) await this.problem(`${way.scroller} does not follow a finger`);
      before = way.by;
      this.swipes += 1;
      if (isStuck || !way.from || (this.engine === 'webkit' && !way.isScene)) await target.evaluate((element, by) => robot.push(element, by), way.by);
      // The first px only tell the browser that this is a swipe.
      else await this.drag(way.from, way.from.map((at, i) => at - Math.sign(way.by[i]) * Math.min(Math.abs(way.by[i]) + 16, way.most)));
    }
    await this.problem(`${name} cannot be brought into view`);
  }

  /**
   * Where to touch it. Whatever keeps a finger from doing so is a problem. `wait`: for so long it may be missing.
   * `anyway`: even when nothing of it is free, as people do. `anywhere`: it is as good beside its middle. `inSight`: nobody
   * should have to look for it. `scene`: it belongs to something that plays on top of the screen.
   */
  async aim(target, name, { family, scene, patience = 3000, wait = PATIENCE_MS, anyway = false, anywhere = false, inSight = false } = {}) {
    await target.waitFor({ timeout: wait });
    await this.survey(scene);
    if (inSight) await this.expectInSight(target, name);
    const look = async isCovered => {
      let spot = null;
      for (let tries = 0; tries < 3 && spot?.isAway !== false; tries += 1) {
        await this.reveal(target, name, { wait, isCovered });
        spot = await target.evaluate((element, options) => robot.aim(element, options), { family, finger: FINGER_PX, patience: anywhere ? LOOK_MS : patience }, { timeout: patience + wait });
        if (!spot) throw new Error(`${name} has gone`);
      }
      return spot;
    };
    let spot = await look(false);
    // What lies under something else is pulled out from there first, if it can be.
    if (spot.obstacle && await target.evaluate(element => robot.wayTo(element, true) !== null)) spot = await look(true);
    const { width, obstacle, isUnseen } = spot;
    if (!width && !anyway) throw new Error(`${name} ${obstacle[0]}`);
    if (obstacle && !anywhere) await this.problem(`${name} ${obstacle[0]}`, obstacle[1]);
    if (isUnseen) await this.problem(`${name} cannot be seen`);
    return spot;
  }
  /** Until everything has. */
  async rest() {
    await this.page.evaluate(patience => robot.rest(patience), PATIENCE_MS).catch(() => {});
  }
  /** Without a swipe, as soon as everything has come to rest. */
  async expectInSight(target, name) {
    await this.rest();
    if (await target.evaluate(element => robot.wayTo(element) !== null)) await this.problem(`${name} is not in sight`);
  }

  /** Touches it, and looks whether the picture answers. */
  async press(target, name, options) {
    if (this.byKeys) return this.type(target, name, options);
    const { x, y, gap } = await this.aim(target, name, options);
    this.touches += 1;
    this.tell(`${name}  ${Math.round(x)},${Math.round(y)}`);
    await this.page.touchscreen.tap(x, y);
    await this.feel(name, gap);
  }
  async feel(name, gap) {
    // Nothing comes back when the touch has led to another page.
    const answer = await this.page.evaluate(patience => robot.answer(patience), ANSWER_MS * 5).catch(() => null);
    if (!answer) return;
    const { ms, moved } = answer;
    const isBusy = gap > BUSY_FRAME_MS;
    this.answers.push({ name, ms: ms ?? Infinity, isBusy });
    // On a busy machine the next move tells whether something has come of it.
    if (ms === null && !isBusy) await this.problem(`nothing happens after a touch on ${name}`);
    // Once in a while it is the machine that is late. Again and again it is the game.
    const calm = this.answers.filter(other => other.name === name && !other.isBusy), late = calm.filter(other => other.ms > ANSWER_MS);
    if (ms > ANSWER_MS && late.length > 1 && late.length > calm.length / 10) await this.problem(`the picture answers late after a touch on ${name}`, `${ms} ms`);
    if (moved) await this.problem('the page as a whole scrolls or is zoomed');
  }
  /** For whoever looks into a problem. */
  tell(what) {
    if (values.verbose) console.log(`    ${this.name} ${((Date.now() - this.start) / 1000).toFixed(1)} s: ${what}`);
  }

  /** Presses a control of the screen, after everything that plays on top of it. */
  async tap(target, name, options) {
    const end = Date.now() + PATIENCE_MS;
    // Something new may come on top at any time. But a slow page has to get enough time in the end.
    for (let tries = 1; ; tries += 1) {
      await this.watch();
      try {
        return await this.press(target, name, { ...options, wait: 1500 * tries, anyway: Date.now() > end });
      } catch (error) {
        if (Date.now() > end) throw error.name === 'TimeoutError' ? new Error(`${name} is not there`) : error;
      }
    }
  }

  async drag(from, to, rest = 0) {
    await this.finger.down(from);
    await sleep(rest);
    for (let step = 1; step <= 10; step += 1) {
      await this.finger.move(from.map((at, i) => at + (to[i] - at) * step / 10));
      await sleep(12);
    }
    // At rest before it is lifted, or the list would roll on.
    await sleep(80);
    await this.finger.up();
    await sleep(60);
  }

  /** Keeps the finger on it until something is there: a locator, or a promise. `meanwhile`: what is done before the finger is lifted. */
  async hold(target, name, awaited, { meanwhile, ...options } = {}) {
    await this.watch();
    // What has to be held under a finger only has to be pressed on a keyboard.
    if (this.byKeys) return this.type(target, name, options);
    const { x, y, gap } = await this.aim(target, name, options);
    this.touches += 1;
    this.tell(`${name}  ${Math.round(x)},${Math.round(y)}, held`);
    await this.finger.down([x, y]);
    try {
      await this.feel(name, gap);
      await (awaited.waitFor?.({ timeout: 5000 }) ?? awaited);
      await meanwhile?.([x, y]);
    } finally {
      await this.finger.up();
    }
  }

  /** The one that is open, if there is one. */
  async closeLayer() {
    const close = this.find('.layer-head button');
    if (!await close.count()) return;
    await this.press(close, '关闭');
    await this.page.locator('.layer').waitFor({ state: 'detached' });
  }

  async write(target, name, text) {
    if (!await target.evaluate(field => field === document.activeElement)) await this.press(target, name);
    await this.page.keyboard.press('ControlOrMeta+a');
    await this.page.keyboard.insertText(text);
  }

  // ── the keyboard ──

  /** Tab by Tab until the control has the focus, and presses it. */
  async type(target, name, { scene, wait = PATIENCE_MS } = {}) {
    await target.waitFor({ timeout: wait });
    await this.survey(scene);
    const look = () => target.evaluate(element => robot.focus(element), null, { timeout: wait });
    for (let tabs = 0; ; tabs += 1) {
      const { where, on, cover, key } = await look();
      // Unless something is just passing over it.
      if (cover && !scene && await sleep(LOOK_MS).then(look).then(later => later.cover === cover)) await this.problem(`the keyboard is on ${on}, which lies under ${cover}`);
      if (where === 'here') {
        this.touches += 1;
        this.tell(`${name}  ${tabs} × Tab`);
        if (!key) return;
        await this.page.keyboard.press(key);
        return this.feel(name, 0);
      }
      if (tabs > MOST_TABS) throw new Error(`the keyboard does not get to ${name}`);
      this.tabs += 1;
      await this.page.keyboard.press(where === 'beside' ? 'ArrowRight' : 'Tab');
    }
  }

  // ── what plays by itself ──

  /** Taps away everything that plays on top of the screen, until nothing more comes. `upTo`: but not this one. */
  async watch({ quiet = 200, upTo } = {}) {
    const most = this.touches + 200;
    let end = Date.now() + 60_000, obstacle = '';
    for (let calm = Date.now(); Date.now() - calm < quiet;) {
      const now = await this.page.evaluate(all => robot.interlude(all), this.interludes).catch(error => {
        if (this.page.isClosed()) throw error;
        return { scene: 'another page' };
      });
      if (!now) {
        await sleep(40);
        continue;
      }
      if (Date.now() > end || this.touches > most) throw new Error(`${now.scene} does not come to an end ${obstacle}`);
      const { scene, control, family, age, isNew } = now, [touches, start] = [this.touches, Date.now()];
      if (scene === upTo) return;
      if (!control) await sleep(40);
      else if (age < LOOK_MS) await sleep(LOOK_MS - age);
      else {
        // It may have gone in this moment. If it is still there the next time, there is something wrong with it.
        const again = obstacle && { anyway: true, patience: ANSWER_MS };
        await this.press(this.find(control).first(), control, { scene, family, wait: 1500, ...again }).then(() => {
          // A long conversation on a slow machine takes its time, as long as it goes on.
          [obstacle, end] = ['', Date.now() + 60_000];
        }, error => { obstacle = reasonOf(error); });
      }
      calm = Date.now();
      quiet = Math.max(quiet, PAUSE_MS);
      let entry = this.shown.findLast(({ type }) => type === scene);
      if (isNew || !entry) this.shown.push(entry = { type: scene, touches: 0, swipes: 0, ms: 0 });
      entry.touches += this.touches - touches;
      entry.ms += calm - start;
    }
  }

  // ── the moves ──

  /**
   * Does something the server has to hear of, and returns its answer. `gesture` is told when the page has sent it, by a
   * promise: so long a finger has to be held down.
   */
  async request(route, gesture, patience = PATIENCE_MS * 2) {
    const isIt = message => new URL(message.url()).pathname.endsWith(`/${route}`);
    // The server's time runs from the touch. A busy machine needs long before it shows where to touch.
    const long = { timeout: patience * 4 }, sent = this.page.waitForRequest(isIt, long), answered = this.page.waitForResponse(isIt, long);
    for (const promise of [sent, answered]) promise.catch(() => {}); // when the gesture has failed before
    await gesture(sent);
    let timer;
    const late = new Promise((_, reject) => { timer = setTimeout(reject, patience, new Error('the server has not heard of it')); });
    return Promise.race([answered, late]).finally(() => clearTimeout(timer));
  }

  /**
   * One move, by its name in the report. When there is no way, `instead` gets it done without a finger, so that a dead end
   * does not hide what is behind it.
   */
  async move(type, act, { name = type, instead } = {}) {
    const [touches, swipes, start] = [this.touches, this.swipes, Date.now()];
    try {
      await act();
    } catch (error) {
      if (!this.view || this.page.isClosed()) throw error; // there is nothing to go on with
      await this.problem(`"${name}" cannot be done: ${reasonOf(error)}`);
      await instead?.();
      await this.load();
      await this.watch();
    }
    this.moves.push({ type, touches: this.touches - touches, swipes: this.swipes - swipes, ms: Date.now() - start });
    await this.snap(name);
    await this.listen();
  }
  /** A picture for the album, if there is one. */
  async snap(name) {
    if (!values.album) return;
    await this.rest();
    this.pictures += 1;
    await this.page.screenshot({ type: 'jpeg', quality: 75, path: path.join(albumOf(this.name), `${String(this.pictures).padStart(3, '0')}-${fileNameOf(name)}.jpg`) });
  }

  // ── on the front page ──

  /**
   * Opens a page, or the same one again, and waits until there is something to see. On a busy machine a browser can take
   * half a minute to draw its first frame, which is not the fault of the game.
   */
  async load(address) {
    await (address ? this.page.goto(base + address) : this.page.reload());
    await this.page.evaluate(() => new Promise(resolve => { requestAnimationFrame(resolve); }));
  }
  /** Takes the seat of somebody who has already played there. */
  async takeSeat(room) {
    const { cookies } = room.session(), { hostname: domain } = new URL(base);
    await this.context.addCookies(cookies.map(cookie => ({ ...cookie, domain })));
  }
  /** The same, and goes straight into the room. */
  async enterRoom(room) {
    await this.takeSeat(room);
    await this.arrive(codeOf(room), () => this.load(new URL(room.url).pathname));
  }
  /** Waits for the room that `gesture` leads into. */
  async arrive(code, gesture) {
    this.view = null;
    await gesture();
    await until(() => this.view && roomOf(this.view).code === code, 'the room');
    await this.watch();
  }
  /** Waits for the shelf that `gesture` leads to, and for the list as it is now. */
  async leave(gesture) {
    this.cases = [];
    await gesture();
    await this.find('.home-note').waitFor();
    await until(() => this.cases.length, 'the list of cases');
  }
  lightLamp() {
    return this.leave(async () => {
      await this.load('/');
      const lamp = this.page.getByRole('button', { name: '点灯' });
      await lamp.waitFor();
      await this.press(lamp, '点灯');
    });
  }

  /** Turns the shelf, by a swipe and by its neighbour in turn, until this case is in front. */
  async takeBook(id) {
    const position = async () => Number((await this.find('.shelf > .sr-only').textContent()).match(/第 (\d+) 本/)[1]) - 1;
    for (let turns = 0; ; turns += 1) {
      const at = await position(), way = indexOf(this.cases, id) - at;
      if (!way) return;
      if (turns > this.cases.length) throw new Error('the shelf does not stop at the case');
      const { width, height } = this.page.viewportSize(), [start, end] = way > 0 ? [0.8, 0.3] : [0.2, 0.7];
      if (turns % 2 || this.byKeys) await this.tap(this.find(`.volume[data-turn=${way > 0 ? 'right' : 'left'}] .volume-press`)[way > 0 ? 'first' : 'last'](), 'the next volume');
      else await this.drag([width * start, height * 0.4], [width * end, height * 0.4]);
      await until(async () => await position() !== at, 'the next volume');
      await this.rest();
    }
  }
  async openBook(id) {
    await this.takeBook(id);
    await this.press(this.find('.home-note button', { hasText: '开卷' }), '开卷', { inSight: true });
    await this.find('.book-lift:not([data-opening])').waitFor();
  }

  /** From the shelf back into a game that has been played on this device. */
  async comeIn(code) {
    const card = this.cases.find(({ games = [] }) => games.some(game => game.code === code));
    if (!card) throw new Error('the game is not on the shelf');
    await this.takeBook(card.id);
    await this.arrive(code, () => this.press(this.find('.home-note button', { hasText: /继续调查|回到座位|翻看案卷/ }), 'the way back into the game', { inSight: true }));
  }
  /** Into any game, with its code on the lock. */
  async dial(code) {
    await this.press(this.find('.lock .wheels'), 'the lock');
    await this.page.keyboard.insertText(code);
    await this.arrive(code, () => this.press(this.find('.lock-open'), '加入'));
  }
  /** Out of the room by its settings, and in again. */
  async comeBack({ byCode = false } = {}) {
    const { code } = roomOf(this.view);
    await this.closeLayer();
    await this.tap(this.find('button[aria-label=设置]'), '设置');
    await this.leave(() => this.press(this.find('.brass-button', { hasText: '离开房间' }), '离开房间'));
    await (byCode ? this.dial(code) : this.comeIn(code));
  }

  // ── on every screen ──

  /** The screens with these names, one after the other, and `look` on each. */
  async everyScreen(look, names = Object.keys(this.screens)) {
    for (const name of names) {
      try {
        await this.screens[name]();
        await this.watch({ quiet: LOOK_MS }); // until the one before is gone
        await this.survey();
        await look(name);
      } catch (error) {
        await this.problem(`${name}: ${reasonOf(error)}`);
        await this.load();
        await this.watch();
      }
      await this.listen();
    }
  }

  /** Loads the page again: the same screen has to come back, and nothing may be played twice. */
  async loadAgain(name) {
    const signs = () => this.find(this.signs).evaluateAll(elements => elements.map(({ className }) => className.split(' ')[0]).join());
    const screen = async () => `${new URL(this.page.url()).hash} ${await signs()}`;
    const [before, touches] = [await screen(), this.touches];
    await this.load();
    for (const end = Date.now() + PATIENCE_MS; await screen() !== before && Date.now() < end;) await sleep(100);
    await this.watch();
    const now = await screen();
    if (now !== before) await this.problem(`${name}: another screen after loading the page again: ${now} instead of ${before}`);
    if (this.touches > touches) await this.problem(`${name}: something is played again after loading the page`);
  }

  /** The back key: one step back in the room, and from its first screen to the front page. Tells whether it has led there. */
  async goBack(name) {
    const trail = await this.page.evaluate(() => history.state?.trail ?? []);
    const expected = trail.length > 1 ? trail.at(-2) || 'the first screen' : 'the front page';
    await this.page.evaluate(() => history.back());
    await sleep(LOOK_MS * 2);
    const { pathname, hash } = new URL(this.page.url()), place = pathname === '/' ? 'the front page' : hash || 'the first screen';
    if (place !== expected) await this.problem(`${name}: the back key leads to ${place} instead of ${expected}`);
    return pathname === '/';
  }

  /** Turns the device on its side and back. */
  async turnTwice() {
    for (let times = 0; times < 2; times += 1) {
      const { width, height } = this.page.viewportSize();
      await this.page.setViewportSize({ width: height, height: width });
      await sleep(LOOK_MS);
      await this.watch();
      await this.survey();
    }
  }

  /** Opens a layer again and again, and has to get rid of it in every way. `open` brings it up. */
  async openAndClose(name, open) {
    for (const [way, close] of Object.entries(WAYS_OUT)) {
      await open();
      await this.find('.layer-panel').waitFor();
      await sleep(LOOK_MS);
      await this.rest();
      await close(this);
      const isGone = await this.page.locator('.layer').waitFor({ state: 'detached' }).then(() => true, () => false);
      if (isGone) continue;
      await this.problem(`${name} cannot be closed by ${way}`);
      await this.page.evaluate(() => { location.hash = location.hash.replace(/&?l=[^&]*/g, ''); });
    }
  }
}

// ───────────────────────── all runs ─────────────────────────

const albumOf = name => path.join(PICTURES, fileNameOf(name));

/** Plays one part in a browser of its own: one browser opens six connections to a server, and every page keeps one. */
async function run(Person, parts, { part, engine, size }) {
  const name = [script, file.id, part, engine, size].join(' ');
  if (values.album) fs.mkdirSync(albumOf(name), { recursive: true });
  const browser = await launch(engine);
  const player = await Person.open(browser, { name, engine, size, byKeys: part === 'keys' });
  let finished = true;
  try {
    await parts[part](player);
    await player.listen();
  } catch (error) {
    finished = false;
    await player.problem(`the run ends here: ${reasonOf(error)}`);
  }
  const { problems, touches, swipes, tabs, byKeys, start } = player, seconds = Math.round((Date.now() - start) / 1000);
  await browser.close();
  console.log(`${finished && !problems.size ? '✓' : '✗'} ${name}: ${finished ? 'to the end' : 'NOT to the end'} in ${seconds} s, ${byKeys ? `${touches} keys pressed after ${tabs} × Tab` : `${touches} touches, ${swipes} swipes`}, ${problems.size} problems`);
  return { finished, player };
}

function summary(runs) {
  const players = runs.map(({ player }) => player);
  const problems = new Map();
  for (const { name, problems: seen } of players) for (const [what, { where, times, picture }] of seen) {
    const entry = problems.get(what) ?? { where, picture, times: 0, names: [] };
    problems.set(what, { ...entry, times: entry.times + times, names: [...entry.names, name.replace(`${script} ${file.id} `, '')] });
  }
  console.log(`\n${problems.size} different problems`);
  for (const [what, { where, times, names, picture }] of [...problems].sort(([, a], [, b]) => b.names.length - a.names.length)) {
    console.log(`  ${what}\n      ${times}×, first ${where} [${path.basename(picture)}], in ${names.join('; ')}`);
  }

  console.log('\nms until the picture answers a touch');
  for (const isBusy of [false, true]) {
    const all = players.flatMap(({ answers }) => answers).filter(answer => answer.isBusy === isBusy).sort((a, b) => a.ms - b.ms);
    if (!all.length) continue;
    const within = part => all[Math.min(all.length - 1, Math.floor(all.length * part))].ms, late = all.filter(({ ms }) => ms > ANSWER_MS);
    console.log(`  ${isBusy ? 'machine busy' : 'machine calm'}: ${all.length} touches, half within ${within(0.5)}, 95 % within ${within(0.95)}, ${late.length} over ${ANSWER_MS}`);
    for (const { name, ms } of late.slice(-5)) console.log(`      ${ms}  ${name}`);
  }
  for (const [title, key] of [['every move takes', 'moves'], ['of that, for what plays in between', 'shown']]) {
    const entries = players.flatMap(player => player[key]);
    if (entries.length) console.log(`\n${title}`);
    for (const [type, all] of Map.groupBy(entries, entry => entry.type)) {
      const mean = (of, unit = 1) => (all.reduce((sum, entry) => sum + entry[of], 0) / all.length / unit).toFixed(1).padStart(5);
      console.log(`  ${String(all.length).padStart(5)}× ${mean('touches')} touches ${mean('swipes')} swipes ${mean('ms', 1000)} s  ${type}`);
    }
  }
  if (problems.size || runs.some(({ finished }) => !finished)) process.exitCode = 1;
}

const serve = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts/dev/serve.mjs'), slot, ...args], { stdio: 'inherit' }).status === 0;

/**
 * Plays every part of a script in both engines and at every size, and sums up what was wrong. `parts`: by name, what the
 * player does. The one called `keys` is played with a keyboard. `once`: those that are the same everywhere.
 */
export async function playAll(Person, parts, { sizes: usual, once }) {
  const [sizes, engines, wanted] = [values.sizes ?? usual, values.engines, values.parts ?? Object.keys(parts).join()].map(list => list.split(','));
  if (sizes.some(size => !SIZES[size])) explain(`There are the sizes ${Object.keys(SIZES)}`);
  if (wanted.some(part => !parts[part])) explain(`There are the parts ${Object.keys(parts)}`);

  const isRunning = !values.prod && await fetch(`${base}/api/cases`).then(({ ok }) => ok, () => false);
  if (!isRunning && !serve('MM_WORDLESS=1', 'MM_FAKE_LLM=slow', ...(values.prod ? ['--prod'] : []))) process.exit(1);
  try {
    if (file !== miniCase && !await isWordless(slot, file)) throw new Error(`${slot} shows the real words. Start it with MM_WORDLESS=1.`);
    fs.mkdirSync(PICTURES, { recursive: true });
    const isWanted = ({ part, size, engine }) => !once.includes(part) || (size === sizes[0] && engine === engines[0]);
    const queue = wanted.flatMap(part => sizes.flatMap(size => engines.map(engine => ({ part, size, engine })))).filter(isWanted), runs = [];
    await Promise.all(Array.from({ length: Number(values['at-once']) }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) runs.push(await run(Person, parts, next));
    }));
    summary(runs);
  } finally {
    if (!isRunning) serve('--stop');
  }
}
