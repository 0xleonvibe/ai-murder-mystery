// Checks everything between the game and the device on /dev/device: sound, presses, keyboard, settings, fonts, offline.
//
//   node scripts/e2e/device.mjs w5                              builds and starts the server of this slot, stops it at the end
//   node scripts/e2e/device.mjs w5 sound press                  only these parts
//   node scripts/e2e/device.mjs http://localhost:4105 sound     a server that is running already
//
// Runs in Chrome and in WebKit. WebKit's Windows build has no sound; its Linux build has (MM_BROWSERS, see browser.mjs), and
// with that the sound is checked there as well, which is as near to an iPad as one gets here. What only a real tablet can
// show is listed in docs/design/CLIENT-API.md.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

import { eachBrowser, open } from '../dev/browser.mjs';
import { isSlot } from '../dev/slots.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SOUNDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/assets/audio.json'), 'utf8'));
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', maxTouchPoints: 5 };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36' };

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const isAudio = url => url.startsWith('/audio/');

/** Asks until the answer is truthy, and gives back the last answer when patience runs out. */
async function until(ask, patience = 4000) {
  const deadline = Date.now() + patience;
  for (;;) {
    const answer = await ask();
    if (answer || Date.now() > deadline) return answer;
    await sleep(40);
  }
}

// ───────────────────────── the world around the page ─────────────────────────

/** The server behind a bad connection: slow, gone, without a certain file, or already running a newer release. */
async function createNetwork(origin) {
  const network = { origin, requests: [], sounds: { open: 0, most: 0 }, delay: () => 0, missing: () => false, offline: false, release: null };
  const server = http.createServer(async ({ url, method, headers, socket }, response) => {
    network.requests.push(url);
    if (isAudio(url)) {
      const { sounds } = network;
      sounds.open += 1;
      sounds.most = Math.max(sounds.most, sounds.open);
      response.on('close', () => { sounds.open -= 1; });
    }
    await sleep(network.delay(url));
    if (network.offline || socket.destroyed) {
      socket.destroy();
    } else if (network.missing(url)) {
      response.writeHead(404).end();
    } else if (network.release && url === '/sw.js') {
      const current = await fetch(origin + url);
      response.writeHead(200, { 'content-type': 'text/javascript', 'x-build': network.release });
      response.end(`${await current.text()}// ${network.release}`);
    } else {
      http.request(origin + url, { method, headers }, answer => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      }).on('error', () => socket.destroy()).end();
    }
  });
  // `next dev` brings a page to life once its socket is connected, and only under the name localhost.
  server.on('upgrade', ({ url, rawHeaders }, socket, head) => {
    const onward = net.connect(new URL(origin).port, 'localhost');
    const lines = rawHeaders.flatMap((name, i) => (i % 2 ? [] : `${name}: ${rawHeaders[i + 1]}`));
    onward.write([`GET ${url} HTTP/1.1`, ...lines, '', ''].join('\r\n'));
    onward.write(head);
    onward.pipe(socket).pipe(onward);
    for (const [end, other] of [[onward, socket], [socket, onward]]) end.on('error', () => {}).on('close', () => other.destroy());
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  network.url = `http://localhost:${server.address().port}`;
  network.close = () => {
    server.close();
    server.closeAllConnections();
  };
  return network;
}

/** Runs in the page before its own code: another device, a window that does not fill the screen, storage switched off. */
function disguise({ device = {}, monitor = {}, storageBlocked }) {
  const pretend = (target, traits) => {
    for (const [key, value] of Object.entries(traits)) Object.defineProperty(target, key, { configurable: true, get: () => value });
  };
  pretend(navigator, device);
  pretend(screen, monitor);
  if (storageBlocked) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
}

/** Opens the lab in a browser profile of its own. `stored` = what localStorage already holds. */
async function openLab(browser, url, { size = 'phone-v', stored = {}, reducedMotion, ...costume } = {}) {
  const localStorage = Object.entries(stored).map(([name, value]) => ({ name, value }));
  const { context, page, problems, close } = await open(browser, size, { reducedMotion, state: { cookies: [], origins: [{ origin: url, localStorage }] } });
  await context.addInitScript(disguise, costume);
  await page.goto(`${url}/dev/device`, { waitUntil: 'commit' });
  await isAlive(page);
  return {
    page,
    close,
    /** What went wrong since the last call. */
    problems: () => [...new Set(problems.splice(0))],
  };
}

const isAlive = page => page.waitForFunction(() => document.getElementById('facts')?.textContent);
const readJson = (page, id) => page.evaluate(name => JSON.parse(document.getElementById(name).textContent), id);
const rootStyle = (page, ...names) => page.evaluate(all => all.map(name => getComputedStyle(document.documentElement).getPropertyValue(name)).join(), names);
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();

const setHidden = (page, hidden) => page.evaluate(value => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

/** Real fingers, sent through the debugger of Chrome. Playwright itself can only tap: elsewhere that happens on lifting it. */
async function fingers(page) {
  if (page.context().browser().browserType().name() !== 'chromium') {
    let touched = [];
    const nothing = async () => {};
    return { down: async (...points) => { [touched] = points; }, move: nothing, up: () => page.touchscreen.tap(...touched), cancel: nothing };
  }
  const debug = await page.context().newCDPSession(page);
  const send = type => (...points) => debug.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return { down: send('touchStart'), move: send('touchMove'), up: send('touchEnd'), cancel: send('touchCancel') };
}

// ───────────────────────── sound ─────────────────────────

const { storm } = SOUNDS.music;
const LOOPS = Object.entries({ ...storm, fireplace: SOUNDS.ambience.fireplace }).filter(([, asset]) => asset.loop);

/** The cue of a source, recognised by the exact length of its loop. */
const nameOf = ({ loop }) => loop && (LOOPS.find(([, asset]) => Math.abs(asset.loop[1] - loop[1]) < 1e-4)?.[0] ?? 'tone');
const names = sources => sources.map(nameOf).sort().join();

/** A piece that has to make room for the one after the next fades within 100 ms, and a fast server answers sooner. */
const MAKING_ROOM_MS = 150;

/** The most pieces of music that are held at the same moment. */
function busiest(sources) {
  const pieces = sources.filter(source => source.loop && nameOf(source) !== 'fireplace');
  return Math.max(...pieces.map(({ startedAt }) => pieces.filter(other => other.startedAt <= startedAt && (other.silentAt ?? Infinity) > startedAt + MAKING_ROOM_MS).length));
}

/** What is left of a recording without its 440 Hz tone, in dB. A loop that is off by a single frame leaves -31. */
function impurity({ samples, rate }) {
  const wave = shift => samples.map((_, i) => Math.sin((2 * Math.PI * 440 * i) / rate + shift));
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const [sine, cosine] = [wave(0), wave(Math.PI / 2)];
  const [a, b] = [dot(samples, sine) / dot(sine, sine), dot(samples, cosine) / dot(cosine, cosine)];
  const rest = samples.map((value, i) => value - a * sine[i] - b * cosine[i]);
  return 10 * Math.log10(dot(rest, rest) / dot(samples, samples));
}

/** Bends in a waveform: small for a tone, large where it jumps. */
const roughness = samples => Math.max(...samples.slice(1, -1).map((value, i) => Math.abs(samples[i] - 2 * value + samples[i + 2])));

async function sound({ check, checkCalm, visit, network }) {
  const lab = await visit();
  const { page } = lab;
  const finger = await fingers(page);
  const tap = async () => {
    await finger.down([30, 30]);
    await finger.up();
  };
  const spy = () => page.evaluate(() => ({ contexts: deviceLab.spy.contexts(), history: deviceLab.spy.history, sounding: [...deviceLab.spy.sounding.values()] }));
  const music = (cue, theme = 'storm') => page.evaluate(([set, name]) => deviceLab.audio.music(deviceLab.themeMusic(set), name), [theme, cue]);
  const ambience = key => page.evaluate(name => deviceLab.audio.ambience(name), key);
  const play = (...effects) => page.evaluate(all => all.forEach(name => deviceLab.audio.play(name)), effects);
  const setVolume = (name, value) => page.getByLabel(name).fill(String(value));
  const record = () => page.evaluate(() => ({ samples: [...deviceLab.spy.record()], rate: deviceLab.spy.contexts().at(-1).sampleRate }));
  const level = () => page.evaluate(() => deviceLab.spy.level());
  /** Sources started while `act` ran and for a moment after it. */
  const started = async (act, wait) => {
    const before = (await spy()).history.length;
    await act();
    await sleep(wait);
    return (await spy()).history.slice(before);
  };

  await music('explore');
  await music('interview');
  await ambience('fireplace');
  await play('tap');
  await sleep(300);
  check('locked: nothing is created or downloaded', !(await spy()).contexts.length && !network.requests.some(isAudio), network.requests.filter(isAudio));
  await finger.down([30, 30]);
  await sleep(100);
  check('locked: touching the screen does not count as a gesture', !(await spy()).contexts.length);
  await finger.up();
  await until(async () => (await spy()).history.length >= 2);
  let now = await spy();
  check('unlocked: lifting the finger starts what was asked for last, from its beginning', now.contexts[0]?.state === 'running'
    && names(now.history) === 'fireplace,interview' && now.history.every(source => source.from === 0.5), now);

  let fresh = await started(async () => { await music('interview'); await ambience('fireplace'); }, 400);
  check('asking for what is already playing changes nothing', !fresh.length, fresh);

  await music('explore');
  await until(async () => (await spy()).history.length === 3);
  now = await spy();
  const overlap = now.history.find(source => nameOf(source) === 'interview').silentAt - now.history[2].startedAt;
  check('a new cue crossfades for three seconds', nameOf(now.history[2]) === 'explore' && Math.abs(overlap - 3000) < 100, now.history);
  await sleep(3200);
  now = await spy();
  check('and then it is alone', names(now.sounding) === 'explore,fireplace', now.sounding);

  network.delay = url => (isAudio(url) ? 300 : 0);
  fresh = await started(async () => {
    // Each only once: the service worker finishes what the page has given up, so the second time it would be there at once.
    for (const cue of ['deduce', 'tension', 'title', 'showdown']) {
      await music(cue);
      await sleep(60);
    }
  }, 1500);
  check('slow network: of many quick changes only the last is ever heard', names(fresh) === 'showdown', fresh);
  network.delay = () => 0;
  for (const cue of ['explore', 'interview', 'tension', 'deduce', 'showdown', 'explore', 'interview', 'tension']) {
    await music(cue);
    await sleep(150);
  }
  await sleep(3500);
  now = await spy();
  check('fast network: never more than two pieces at a time, and the last one stays', busiest(now.history) === 2 && names(now.sounding) === 'fireplace,tension', [busiest(now.history), now.sounding]);

  // ── the loop itself
  await click(page, '循环测试音');
  await ambience(null);
  await sleep(4500);
  const noise = [];
  for (let i = 0; i < 3; i += 1) {
    noise.push(impurity(await record()));
    await sleep(300);
  }
  check('a looping tone leaves the page without a single click', noise.every(db => db < -55), noise);

  // ── volume
  const loud = await level();
  await setVolume('music', 0.2);
  await sleep(300);
  const { samples } = await record();
  const quiet = await level();
  check('the volume follows the slider at once', Math.abs(quiet / loud - 0.2 ** 2 / 0.7 ** 2) < 0.01, [loud, quiet]);
  check('and without a click', roughness(samples) < loud * 0.01, roughness(samples) / loud);
  await setVolume('music', 0);
  await sleep(400);
  check('zero is silence', await level() < 1e-4, await level());
  network.requests.length = 0;
  fresh = await started(() => music('truth'), 400);
  check('muted: nothing is downloaded', !fresh.length && !network.requests.some(isAudio), network.requests);
  fresh = await started(() => setVolume('music', 0.7), 600);
  check('unmuted: the piece the screen wants by now comes in', fresh.length === 1 && Math.abs(fresh[0].length - storm.truth.seconds) < 0.1, fresh);

  // ── effects
  fresh = await started(() => play('tap', 'tap', 'evidence'), 300);
  check('the same effect twice at once is heard once, different ones together', fresh.length === 2, fresh);
  fresh = await started(async () => { await play('tap'); await sleep(100); await play('tap'); }, 300);
  check('but twice when a moment apart', fresh.length === 2, fresh);
  await setVolume('sfx', 0);
  fresh = await started(() => play('confirm'), 300);
  check('muted effects are not even started', !fresh.length, fresh);
  await setVolume('sfx', 0.9);

  // ── leaving and coming back
  await click(page, '循环测试音');
  await sleep(500);
  await setHidden(page, true);
  await until(async () => (await spy()).contexts[0].state === 'suspended');
  const asleep = (await spy()).contexts[0];
  await sleep(300);
  const still = (await spy()).contexts[0];
  check('hidden: everything stands still', asleep.state === 'suspended' && still.currentTime === asleep.currentTime, [asleep, still]);
  fresh = await started(() => setHidden(page, false), 700);
  now = await spy();
  check('visible again: it goes on where it was', now.contexts[0].state === 'running' && now.contexts[0].currentTime > still.currentTime && !fresh.length, now.contexts);

  // As after a lock screen on an iPad: the context promises to resume and does not (WebKit 263627).
  const frozen = await page.evaluate(async () => {
    const [node, { from, clock, loop }] = [...deviceLab.spy.sounding].at(-1);
    node.context.resume = () => Promise.resolve();
    await node.context.suspend();
    return { position: from + node.context.currentTime - clock, loop };
  });
  fresh = await started(() => sleep(700), 0);
  check('stuck: nothing is rebuilt without a gesture', !fresh.length && (await spy()).contexts.length === 1);
  fresh = await started(tap, 700);
  now = await spy();
  const [start, end] = frozen.loop;
  const expected = start + ((frozen.position - start) % (end - start));
  check('stuck: the next tap replaces the context', now.contexts.map(context => context.state).join() === 'closed,running', now.contexts);
  check('stuck: and the music goes on at the same place', names(fresh) === 'tone' && Math.abs(fresh[0].from - expected) < 0.01, [fresh, expected]);
  await page.evaluate(async () => {
    const { context } = [...deviceLab.spy.sounding.keys()].at(-1);
    context.resume = async () => {
      await new Promise(resolve => setTimeout(resolve, 800));
      return AudioContext.prototype.resume.call(context);
    };
    await context.suspend();
  });
  await sleep(1200);
  await started(tap, 700);
  check('one that was only slow to wake up is kept', (await spy()).contexts.map(context => context.state).join() === 'closed,running', (await spy()).contexts);
  checkCalm(lab);

  network.missing = isAudio;
  fresh = await started(() => music('title', 'tang'), 400);
  const complaints = lab.problems();
  check('a missing file is silence, not an exception', !fresh.length && !complaints.some(line => line.startsWith('exception')), complaints);
  network.missing = () => false;
  fresh = await started(() => music('title', 'tang'), 600);
  check('and is asked for again next time', fresh.length === 1, fresh);

  network.offline = true;
  fresh = await started(async () => { await music('explore', 'tang'); await ambience('train'); }, 1500);
  network.offline = false;
  check('offline: silence', !fresh.length, fresh);
  fresh = await started(() => page.evaluate(() => dispatchEvent(new Event('online'))), 1000);
  check('online again: music and ambience come in, although nobody has asked again', fresh.length === 2, fresh);
  network.missing = isAudio;
  await music('title', 'shanghai');
  await sleep(300);
  network.missing = () => false;
  fresh = await started(() => sleep(3500), 0);
  check('so does a piece that got lost, after a few seconds', fresh.length === 1, fresh);
  await lab.close();

  Object.assign(network, { requests: [], sounds: { open: 0, most: 0 }, delay: url => (isAudio(url) ? 100 : 0) });
  const patient = await visit();
  await patient.page.clock.install();
  await patient.page.evaluate(() => {
    deviceLab.audio.music(deviceLab.themeMusic('storm'), 'explore');
    deviceLab.audio.ambience('fireplace');
  });
  await patient.page.touchscreen.tap(30, 30);
  const fetched = () => network.requests.filter(isAudio);
  await until(() => fetched().length > 5);
  const [first, second] = fetched();
  check('one sound is fetched at a time, music and ambience before the effects', network.sounds.most === 1
    && first === storm.explore.src && second === SOUNDS.ambience.fireplace.src, [network.sounds, first, second]);
  network.delay = url => (isAudio(url) ? 60_000 : 0);
  await sleep(500);
  const { length: hanging } = fetched();
  await sleep(500);
  const waits = fetched().length === hanging;
  await patient.page.clock.fastForward(20_000);
  check('one that hangs holds up the others for twenty seconds only', waits && await until(() => fetched().length === hanging + 1), [hanging, fetched().length]);
  await patient.close();

  network.delay = url => (isAudio(url) ? 500 : 0);
  const slow = await visit();
  await click(slow.page, 'confirm');
  await sleep(1500);
  const late = await slow.page.evaluate(() => deviceLab.spy.history.length);
  check('an effect that would come too late is not played', late === 0, late);
  await slow.close();
}

/** Decoders differ in how much silence they leave at the start of a file. A shift would be heard at every joint. */
async function loops({ check, visit }) {
  const { page, close } = await visit();
  const all = Object.values({ ...SOUNDS.music, ambience: SOUNDS.ambience }).flatMap(Object.values).filter(asset => asset.loop);
  const shifted = await page.evaluate(async assets => {
    const found = [];
    for (const { src, loop } of assets) {
      const file = await (await fetch(src)).arrayBuffer();
      const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file);
      const samples = buffer.getChannelData(0);
      const [start, end] = loop.map(seconds => Math.round(seconds * buffer.sampleRate));
      // Both ends of a loop are surrounded by the same half second of sound.
      const distance = shift => {
        let sum = 0;
        for (let i = -9600; i < 9600; i += 1) sum += (samples[start + i] - samples[end + i + shift]) ** 2;
        return sum;
      };
      const best = [-3, -2, -1, 0, 1, 2, 3].reduce((a, b) => (distance(b) < distance(a) ? b : a));
      if (best !== 0) found.push({ src, best });
    }
    return found;
  }, all);
  check(`all ${all.length} loops join exactly in the decoder of this browser`, !shifted.length, shifted);
  await close();
}

// ───────────────────────── presses ─────────────────────────

async function press({ check, checkCalm, visit, engine }) {
  const lab = await visit();
  const { page } = lab;
  const spotIn = async (selector, dx, dy) => {
    const element = page.locator(selector);
    await element.scrollIntoViewIfNeeded();
    const { x, y } = await element.boundingBox();
    return [x + dx, y + dy];
  };
  const spot = await spotIn('#press-area', 30, 30);
  const inside = await spotIn('#press-inner', 20, 20);
  const touch = engine === 'chrome' && await fingers(page);
  const pointer = touch || {
    down: async at => { await page.mouse.move(...at); await page.mouse.down(); },
    move: at => page.mouse.move(...at),
    up: () => page.mouse.up(),
  };
  const pressFor = async (ms, [x, y] = spot, drift = 0) => {
    await pointer.down([x, y]);
    if (drift) await pointer.move([x + drift, y]);
    await sleep(ms);
    await pointer.up();
  };

  const gives = async (what, gesture, expected) => {
    const before = await readJson(page, 'press');
    await gesture();
    await sleep(120);
    const after = await readJson(page, 'press');
    const change = Object.fromEntries(Object.keys(after).map(key => [key, after[key] - before[key]]).filter(([, count]) => count));
    check(what, JSON.stringify(change) === JSON.stringify(expected), change);
  };
  const HOLD = { holdStart: 1, holdEnd: 1 };

  await gives('a short press is a tap', () => pressFor(80), { tap: 1 });
  await gives('a slow one too', () => pressFor(150), { tap: 1 });
  await gives('a long press is a hold and no tap', () => pressFor(700), HOLD);
  await gives('a tap on an inner button is its own', () => pressFor(80, inside), { innerTap: 1 });
  await gives('a hold on it belongs to the element around, without a tap', () => pressFor(700, inside), HOLD);
  await gives('a tap right after a hold counts', async () => { await pressFor(600); await pressFor(50); }, { tap: 1, ...HOLD });
  await gives('a trembling finger may hold', () => pressFor(600, spot, 6), HOLD);
  await gives('a moving one neither taps nor holds', () => pressFor(600, spot, 14), {});
  const turning = await spotIn('#press-turning', 60, 25);
  await gives('a page that turns under the finger is not pressed when it is lifted', () => pressFor(700, turning), {});
  await gives('but by the next tap', () => pressFor(80, turning), { turnedTap: 1 });
  if (touch) {
    await gives('two fingers do nothing', async () => {
      await touch.down(spot);
      await touch.down(spot, inside);
      await sleep(600);
      await touch.up();
    }, {});
    await gives('a second finger ends a hold', async () => {
      await touch.down(spot);
      await sleep(600);
      await touch.down(spot, inside);
    }, HOLD);
    await gives('and lifting both changes nothing', () => touch.up(), {});
    await gives('the system taking over ends it too', async () => {
      await touch.down(spot);
      await sleep(600);
      await touch.cancel();
    }, HOLD);
    const [x, y] = await spotIn('#press-scroller', 100, 100);
    await gives('dragging a picture does not tap it', async () => {
      await touch.down([x, y]);
      for (let i = 1; i <= 8; i += 1) await touch.move([x, y - i * 8]);
      await touch.up();
    }, {});
    check('but scrolls it', await page.locator('#press-scroller').evaluate(element => element.scrollTop) > 30);
  }
  const type = async (...keys) => { for (const key of keys) await page.keyboard.press(key); };
  await page.locator('#press-area').focus();
  await gives('Enter and the space bar tap', () => type('Enter', ' '), { tap: 2 });
  await page.locator('#press-inner').focus();
  await gives('also on a button, once each', () => type('Enter', ' '), { innerTap: 2 });
  await gives('holding Enter down does not repeat', async () => {
    for (let i = 0; i < 5; i += 1) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
  }, { innerTap: 1 });
  checkCalm(lab);
  await lab.close();
}

// ───────────────────────── screen, keyboard, installing ─────────────────────────

async function screenAndKeyboard({ check, checkCalm, visit, engine }) {
  const lab = await visit({ device: ANDROID });
  const { page } = lab;

  /** The on-screen keyboard as browsers report it: only the visual viewport shrinks. */
  const setViewport = (height, offsetTop) => page.evaluate(values => {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(visualViewport, key, { configurable: true, get: () => value });
    visualViewport.dispatchEvent(new Event('resize'));
  }, { height, offsetTop });
  const field = page.locator('#keyboard-field');
  const inset = async () => `${await rootStyle(page, '--kb')},${await page.locator('#keyboard-inset').textContent()}`;
  await setViewport(600, 0);
  check('a small viewport alone is no keyboard', await inset() === '0px,0', await inset());
  await field.focus();
  check('keyboard up: --kb is its height', await inset() === '315px,315', await inset());
  const bar = await page.locator('label', { has: field }).boundingBox();
  check('the input bar rests on it', Math.round(bar.y + bar.height) === 600, bar);
  await setViewport(600, 40);
  check('a page pushed up by the browser is taken into account', await inset() === '275px,275', await inset());
  await field.blur();
  check('keyboard down: 0, even if the viewport stays small', await inset() === '0px,0', await inset());

  const menuOpens = (selector, pointerType) => page.locator(selector).evaluate((element, type) => (
    element.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: type }))
  ), pointerType);
  check('a long press opens no menu, except in a field and for a mouse', !await menuOpens('#press-area', 'touch')
    && await menuOpens('#keyboard-field', 'touch') && await menuOpens('#press-area', 'mouse'));
  const css = await page.evaluate(() => {
    const [body, input] = ['body', '#keyboard-field'].map(selector => getComputedStyle(document.querySelector(selector)));
    const select = style => style.userSelect || style.webkitUserSelect;
    return [body.touchAction, select(body), select(input), parseFloat(input.fontSize) >= 16].join();
  });
  check('fingers only scroll, nothing can be selected, fields work', css === 'pan-x pan-y,none,text,true', css);
  const lock = await page.evaluate(() => {
    const seen = () => `${getComputedStyle(document.body).overflowY} ${document.body.clientHeight === innerHeight}`;
    const before = seen();
    const stage = Object.assign(document.createElement('div'), { className: 'stage' });
    document.body.append(stage);
    const during = seen();
    stage.remove();
    return [before, during].join();
  });
  check('a stage fills the page and stops it from scrolling', lock === 'visible false,hidden true', lock);

  if (engine === 'chrome') {
    const debug = await page.context().newCDPSession(page);
    await debug.send('Input.synthesizePinchGesture', { x: 200, y: 300, scaleFactor: 2.5, relativeSpeed: 1600, gestureSourceType: 'touch' });
    const scale = await page.evaluate(() => visualViewport.scale);
    check('two fingers do not zoom the page', scale === 1, scale);

    await debug.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 24, right: 10, bottom: 20, left: 12 } });
    const safe = async () => (await readJson(page, 'facts')).安全区;
    check('safe areas arrive in --safe-*', await until(async () => await safe() === '24px 10px 20px 12px'), await safe());

    await click(page, '全屏');
    const entered = await until(() => page.evaluate(() => !!document.fullscreenElement));
    await click(page, '退出全屏');
    check('Android: fullscreen on and off', entered && await until(() => page.evaluate(() => !document.fullscreenElement)));

    await page.evaluate(() => {
      window.buzzes = [];
      navigator.vibrate = pattern => buzzes.push(pattern.join());
    });
    await click(page, '震动 success');
    await click(page, 'haptics: true');
    await click(page, '震动 heavy');
    const buzzes = await page.evaluate(() => window.buzzes);
    check('Android: vibrates, unless switched off', buzzes.join(' ') === '14,70,24', buzzes);
  }

  await page.evaluate(() => {
    window.locks = { taken: 0, released: 0 };
    navigator.wakeLock.request = async () => {
      locks.taken += 1;
      return { release: async () => { locks.released += 1; } };
    };
  });
  const locks = () => page.evaluate(() => `${window.locks.taken},${window.locks.released}`);
  await click(page, '屏幕常亮：关');
  await setHidden(page, true);
  await setHidden(page, false);
  check('the screen stays on, also after coming back', await locks() === '2,0', await locks());
  await click(page, '屏幕常亮：开');
  check('and may go dark afterwards', await locks() === '2,1', await locks());

  await page.evaluate(() => {
    window.prompts = 0;
    dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { prompts += 1; } }));
  });
  await click(page, '安装');
  check('Android: an install button when Chrome offers it, good for one question', await page.evaluate(() => window.prompts) === 1 && await page.getByText('不提供安装').count() === 1);
  checkCalm(lab);
  await lab.close();

  const tab = await visit({ size: 'ipad-h', device: IPAD });
  const guide = tab.page.getByRole('button', { name: '添加到主屏幕' });
  check('iPad: no fullscreen, but the way to the home screen', await tab.page.getByText('不提供全屏').count() === 1 && await guide.count() === 1);
  await guide.click();
  await tab.page.reload();
  await isAlive(tab.page);
  check('iPad: the hint knows that it has been seen', (await guide.textContent()).includes('看过'));
  check('iPad: no window buttons in a tab', await rootStyle(tab.page, '--wc-top') === '0px');
  await tab.close();

  for (const [what, monitor, expected] of [
    ['fills the screen', { width: 1180, height: 820 }, '0px,0px'],
    ['fills the screen, seen from its other side', { width: 820, height: 1180 }, '0px,0px'],
    ['is a small window', { width: 1366, height: 1024 }, '44px,76px'],
  ]) {
    const app = await visit({ size: 'ipad-h', device: { ...IPAD, standalone: true }, monitor });
    const seen = await rootStyle(app.page, '--wc-top', '--wc-left');
    check(`iPad app that ${what}: ${expected} for the window buttons, nothing to install`, seen === expected && await app.page.getByText('不提供安装').count() === 1, seen);
    await app.close();
  }
}

// ───────────────────────── settings ─────────────────────────

async function settings({ check, checkCalm, visit }) {
  const defaults = { music: 0.7, sfx: 0.9, voice: 1, textSpeed: 'normal', fontScale: 1, reduceMotion: false, showHotspots: false, tips: true, haptics: true };
  const lab = await visit({ reducedMotion: 'reduce' });
  const { page } = lab;
  const reducesMotion = async () => (await readJson(page, 'settings')).reduceMotion;

  check('less motion follows the system', await reducesMotion());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  check('also while the page is open', await until(async () => !await reducesMotion()));
  await click(page, 'reduceMotion: false');
  await click(page, 'reduceMotion: true');
  await click(page, '字号 1.3');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const saved = await page.evaluate(() => localStorage.getItem('mm:settings'));
  check('only what the player chose is stored', saved === '{"reduceMotion":false,"fontScale":1.3}', saved);
  await page.reload();
  await isAlive(page);
  check('the choice outlives a reload and beats the system', !await reducesMotion());
  check('the text size is on the root element', await rootStyle(page, '--fs') === '1.3');
  checkCalm(lab);
  await lab.close();

  for (const [what, options] of [
    ['garbage', { stored: { 'mm:settings': '{"music":' } }],
    ['values that make no sense', { stored: { 'mm:settings': '{"music":7,"fontScale":"big","tips":null,"haptics":[]}' } }],
    ['something else entirely', { stored: { 'mm:settings': '"hello"' } }],
    ['storage switched off', { storageBlocked: true }],
  ]) {
    const visitor = await visit(options);
    const first = await readJson(visitor.page, 'settings');
    await click(visitor.page, 'fast');
    const { textSpeed } = await readJson(visitor.page, 'settings');
    const complaints = visitor.problems();
    check(`${what}: the defaults, still adjustable, no errors`, JSON.stringify(first) === JSON.stringify(defaults) && textSpeed === 'fast' && !complaints.length, [first, textSpeed, complaints]);
    await visitor.close();
  }
}

// ───────────────────────── fonts, cache, releases ─────────────────────────

async function fonts({ check, checkCalm, visit, network }) {
  const isReady = page => page.locator('#font-sample').getAttribute('data-ready').then(value => value === 'true');
  /** How many of our own files, or of the slices of the package, are in this state. */
  const count = (page, kind, state = 'loaded') => page.evaluate(([isOwn, status]) => [...document.fonts].filter(face => face.status === status && face.family.includes('Tideng') === isOwn).length, [kind === 'own', state]);

  const lab = await visit();
  await until(() => isReady(lab.page));
  await sleep(500);
  const files = network.requests.filter(url => url.endsWith('.woff2')), slices = files.filter(url => !url.startsWith('/fonts/'));
  const { bytes, blocking } = await lab.page.evaluate(async () => {
    const html = await (await fetch(location.href)).text();
    return {
      bytes: performance.getEntriesByType('resource').filter(({ name }) => name.endsWith('.woff2')).reduce((sum, file) => sum + file.encodedBodySize, 0),
      blocking: [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(match => match[1]),
    };
  });
  check(`a page fetches our own files for the interface, and only the slices it needs: ${files.length - slices.length} and ${slices.length} of 103, ${Math.round(bytes / 1024)} KB`,
    files.length - slices.length === 2 && await count(lab.page, 'own') === 2 && slices.length === await count(lab.page, 'slices') && slices.length < 25 && bytes < 2e6, files);
  const hasFaces = url => lab.page.evaluate(async address => (await (await fetch(address)).text()).includes('@font-face'), url);
  const [early, later] = [blocking, network.requests.filter(url => url.endsWith('.css') && !blocking.includes(url))];
  const lists = [];
  for (const url of new Set([...early, ...later])) if (await hasFaces(url)) lists.push(url);
  check('the list of slices comes after the first paint', lists.length === 1 && later.includes(lists[0]), { early, later, lists });
  await lab.page.goto(network.url);
  check('our own files arrive on every page', await until(async () => await count(lab.page, 'own') === 2));
  checkCalm(lab);
  await lab.close();

  network.delay = url => (lists.includes(url) || url.endsWith('.woff2') ? 6000 : 0);
  const slow = await visit();
  const paint = await slow.page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime);
  const isEarly = await isReady(slow.page);
  await sleep(2700);
  check('slow network: the page is painted, a title waits 2.5 seconds and then makes do', paint < 6000 && !isEarly && await isReady(slow.page), [paint, isEarly]);
  await slow.close();
  network.delay = () => 0;

  const goOnline = page => page.evaluate(() => dispatchEvent(new Event('online')));
  network.missing = url => lists.includes(url);
  const without = await visit();
  await until(() => isReady(without.page));
  check('no list of slices: our own files are enough for a title', await count(without.page, 'own') === 2 && await count(without.page, 'slices') === 0);
  await goOnline(without.page);
  await sleep(300);
  network.missing = () => false;
  await goOnline(without.page);
  check('it is fetched as soon as it can be', await until(() => count(without.page, 'slices')));
  await without.close();

  const known = new Set();
  network.missing = url => url.endsWith('.woff2') && [...known.add(url)].indexOf(url) % 2 === 0;
  const patchy = await visit();
  const countAll = async state => await count(patchy.page, 'own', state) + await count(patchy.page, 'slices', state);
  check('some files are lost, one of our own among them', await until(async () => await countAll('error') > 1 && await count(patchy.page, 'own') === 1));
  const kept = await countAll('loaded');
  network.missing = () => false;
  network.requests.length = 0;
  await goOnline(patchy.page);
  check('they are fetched again', await until(async () => await countAll('loaded') > kept && await countAll('error') === 0));
  await sleep(300);
  const again = network.requests.filter(url => url.endsWith('.woff2'));
  check('and only they', again.length === new Set(again).size && again.length < files.length, [again.length, files.length]);
  await patchy.close();
}

async function cache({ check, checkCalm, visit, network }) {
  const lab = await visit();
  const { page } = lab;
  const update = page.getByRole('button', { name: '有新版本' });
  const cached = () => page.evaluate(async () => (await (await caches.open('files-1')).keys()).map(({ url }) => new URL(url).pathname));

  check('the service worker takes over on the first visit', await until(() => page.evaluate(() => !!navigator.serviceWorker.controller)));
  await page.reload();
  await isAlive(page);
  // Fetched like this and not by the sound of the game, which goes on for seconds. Playwright attaches a debugger to the
  // service worker, and Chrome never replaces one with a debugger that is busy when the newer one comes.
  await page.evaluate(urls => Promise.all(urls.map(url => fetch(url).then(response => response.blob()))), [storm.explore.src, '/api/cases', '/ui/dust.webp', '/manifest.webmanifest']);
  await until(async () => (await cached()).includes(storm.explore.src));
  const files = await cached();
  check('only files named by their content and the textures are kept', files.length > 5 && files.every(file => /^\/(_next\/static|audio|cases|brand|fonts|ui)\//.test(file)), files);
  const before = network.requests.length;
  network.delay = url => (url === '/ui/dust.webp' ? 600 : 0);
  const waited = await page.evaluate(async () => {
    const start = performance.now();
    await (await fetch('/ui/dust.webp', { cache: 'no-store' })).blob(); // Chrome could do the same with its own cache
    return performance.now() - start;
  });
  check('a texture is there at once, and renewed for the next visit', waited < 300 && await until(() => network.requests.includes('/ui/dust.webp', before)), Math.round(waited));
  network.delay = () => 0;
  await setHidden(page, false);
  await sleep(400);
  check('coming back to the same release asks for nothing', network.requests.filter(url => url === '/sw.js').length > 1 && await update.count() === 0);
  checkCalm(lab);
  const absent = await page.evaluate(async () => {
    const { status, headers } = await fetch('/audio/none.m4a');
    return `${status} ${headers.get('Cache-Control')}`;
  });
  check('a missing file is not remembered as missing', absent.startsWith('404') && !absent.includes('immutable'), absent);

  network.release = 'newer';
  await setHidden(page, false);
  check('coming back to a newer release offers it', await until(() => update.count()));
  const replaced = await page.evaluate(() => new Promise(resolve => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true));
    navigator.serviceWorker.ready.then(registration => registration.update());
    setTimeout(() => resolve(false), 4000);
  }));
  check('its service worker takes over the open page and keeps the files', replaced && (await cached()).includes(storm.explore.src));
  await page.evaluate(() => { window.isOld = true; });
  await update.click();
  check('one tap loads it', await until(() => page.evaluate(() => !window.isOld).catch(() => false)));
  await isAlive(page);

  await page.evaluate(async () => {
    const store = await caches.open('files-1');
    await Promise.all(Array.from({ length: 3100 }, (_, i) => store.put(`/audio/filler-${i}`, new Response(''))));
  });
  await page.reload();
  // By then the page may have put its own files back, which makes a few more than the limit.
  check('the cache does not grow without end, the oldest go first', await until(async () => {
    const kept = await cached();
    return kept.length < 3100 && !kept.includes('/audio/filler-0') && kept.includes('/audio/filler-3099');
  }));

  const notice = page.getByRole('heading', { name: '连不上服务器' });
  network.offline = true;
  await page.reload();
  check('offline: a notice instead of the page of the browser', await notice.count() === 1);
  await click(page, '再试一次');
  await page.waitForLoadState();
  check('offline: trying again shows it again', await notice.count() === 1);
  network.offline = false;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  check('online again: the page comes back by itself', await until(() => page.locator('#facts').count()));
  await lab.close();
}

/** A tablet that opens the address of a computer in the same network. Without https most of the platform is missing. */
async function plainHttp({ check, checkCalm, visit, network }) {
  const address = Object.values(os.networkInterfaces()).flat().find(({ family, internal }) => family === 'IPv4' && !internal)?.address;
  if (!address) return;
  const lab = await visit({ url: network.origin.replace('localhost', address), device: ANDROID });
  const facts = await readJson(lab.page, 'facts');
  check('no secure context, no service worker', !facts.安全上下文 && facts.缓存服务 === '不支持', facts);
  await lab.page.evaluate(() => deviceLab.audio.music(deviceLab.themeMusic('tang'), 'explore'));
  await click(lab.page, '屏幕常亮：关');
  check('sound works all the same', await until(() => lab.page.evaluate(() => deviceLab.spy.level() > 0.001)));
  checkCalm(lab);
  await lab.close();
}

/** Only a development server names every difference between its HTML and the first render in the browser. */
async function hydration({ check, visit, network }) {
  const stored = { 'mm:settings': '{"music":0.1,"fontScale":1.3,"textSpeed":"fast","reduceMotion":true,"haptics":false}', 'mm:install-hint-seen': 'true' };
  for (const [what, options] of [
    ['a first visit', {}],
    ['an Android phone with settings of its own', { stored, device: ANDROID, reducedMotion: 'reduce' }],
    ['an iPad app in a small window', { stored, size: 'ipad-h', device: { ...IPAD, standalone: true }, monitor: { width: 1366, height: 1024 } }],
  ]) {
    const { page, problems, close } = await visit(options);
    await page.goto(network.url);
    await sleep(500);
    const complaints = problems().filter(line => /hydrat|did(n't| not) match/i.test(line));
    check(`${what}: the server and the browser draw the same`, !complaints.length, complaints);
    await close();
  }
}

// ───────────────────────── running it ─────────────────────────

const BOTH = ['chrome', 'webkit'];
const WITH_SOUND = process.env.MM_BROWSERS ? BOTH : ['chrome'];
const PARTS = {
  sound: { test: sound, engines: WITH_SOUND, alone: true }, // it measures time
  loops: { test: loops, engines: WITH_SOUND },
  press: { test: press, engines: BOTH },
  screen: { test: screenAndKeyboard, engines: BOTH },
  settings: { test: settings, engines: BOTH },
  fonts: { test: fonts, engines: BOTH },
  cache: { test: cache, engines: ['chrome'] },
  http: { test: plainHttp, engines: ['chrome'] },
  hydration: { test: hydration, engines: BOTH, needsDev: true },
};

const [target = '', ...only] = process.argv.slice(2);
const isRunning = /^https?:/.test(target);
if ((!isRunning && !isSlot(target)) || only.some(name => !PARTS[name])) {
  console.error(`usage: device.mjs wN|<url> [${Object.keys(PARTS).join('|')} …]`);
  process.exit(2);
}

/** Starts or stops the server of the slot and gives back its address. */
function serve(...args) {
  if (isRunning) return target;
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'scripts/dev/serve.mjs'), target, ...args], { encoding: 'utf8' });
  if (status !== 0) throw new Error(stderr);
  return stdout.split(' ')[0].trim();
}

const results = { passed: 0, failed: 0 };

/** Every part has browser profiles and a connection of its own, so they can run side by side. */
async function run([name, { test }], browser, engine, origin) {
  const lines = [`── ${name} (${engine})`];
  const check = (what, ok, seen) => {
    results[ok ? 'passed' : 'failed'] += 1;
    lines.push(`${ok ? 'ok    ' : 'FAILED'} ${what}${ok || seen === undefined ? '' : `\n       ${JSON.stringify(seen)}`}`);
  };
  const checkCalm = ({ problems }) => {
    const seen = problems();
    check('no errors', !seen.length, seen);
  };
  const network = await createNetwork(origin);
  const visit = ({ url = network.url, ...options } = {}) => openLab(browser, url, options);
  try {
    await test({ check, checkCalm, visit, network, engine });
  } catch (error) {
    check('runs to its end', false, error.message.split('\n').slice(0, 4));
  }
  network.close();
  console.log(lines.join('\n'));
}

const parts = Object.entries(PARTS).filter(([name]) => !only.length || only.includes(name));
try {
  for (const needsDev of [false, true]) {
    const group = parts.filter(([, part]) => !!part.needsDev === needsDev);
    if (!group.length) continue;
    const origin = needsDev ? serve() : serve('--prod');
    await eachBrowser(BOTH.filter(engine => group.some(([, { engines }]) => engines.includes(engine))), async (browser, engine) => {
      const mine = group.filter(([, { engines }]) => engines.includes(engine));
      for (const part of mine.filter(([, { alone }]) => alone)) await run(part, browser, engine, origin);
      await Promise.all(mine.filter(([, { alone }]) => !alone).map(part => run(part, browser, engine, origin)));
    });
  }
} finally {
  serve('--stop');
}
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed ? 1 : 0);
