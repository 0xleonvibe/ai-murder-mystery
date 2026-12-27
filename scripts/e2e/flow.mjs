// lib/client in real browsers, on the trial page /dev/flow: what a fake history and a fake network cannot prove.
//
//   node scripts/e2e/flow.mjs w4 [--prod]             starts a server in that slot and stops it again
//   node scripts/e2e/flow.mjs http://localhost:4104   uses one that runs with MM_FAKE_LLM=slow
//   …followed by any of: chrome, webkit, names of scenarios
//
// Without --prod, every file that is saved meanwhile reloads something in the pages under test.
// Every scenario has a room of its own and every player a browser profile, so several run at the same time.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { check, finish } from '../../tests/support/check.ts';
import { ACT1, ACT2, WIN, inspect, meet, start, visit } from '../../tests/support/game.ts';
import { asOffered, isChoice } from '../../tests/support/options.ts';
import { eachBrowser, open } from '../dev/browser.mjs';
import { addressOf, isSlot } from '../dev/slots.mjs';

const [target = '', ...options] = process.argv.slice(2);
const slot = isSlot(target) ? target : undefined;
if (!slot && !target.startsWith('http')) {
  console.error('usage: flow.mjs wN|<url> [--prod] [chrome|webkit|<scenario>…]');
  process.exit(2);
}
const base = slot ? addressOf(slot) : target;
const AT_ONCE = 3;
/** What the browsers have to say about files they cannot get, directly or through the service worker. */
const UNREACHABLE = /Failed to load resource|Fetch API cannot load|FetchEvent\.respondWith received an error/;

/** One person with a browser window of their own, in front of the trial page. */
class Player {
  /** Errors on the page that belong to the scenario. */
  expected = [];
  requests = [];

  constructor({ context, page, problems }) {
    Object.assign(this, { context, page, problems });
    page.on('request', request => this.requests.push(request));
  }

  // ── without the page ──

  /** Straight to the server, with the cookies of this browser. */
  async post(url, data) {
    const response = await this.context.request.post(base + url, { data });
    if (!response.ok()) throw new Error(`${url}: ${response.status()} ${(await response.text()).slice(0, 200)}`);
    return response.json();
  }
  async createRoom() {
    Object.assign(this, await this.post('/api/room', { mode: 'detective', caseId: 'mini-case', hostName: '沈砚' }));
  }
  async play(...actions) {
    for (const action of actions) await this.post(`/api/room/${this.roomId}/case`, { requestId: randomUUID(), action: await this.offered(action) });
  }
  /** An action by the ids of the case file, by those of this room. */
  async offered(action) {
    return isChoice(action) ? asOffered(action, miniCase, await (await this.context.request.get(`${base}/api/room/${this.roomId}/state`)).json()) : action;
  }
  /** Stands between page and server. Call it before the page is opened: a route does not see the requests of a page with a service worker. */
  async intercept(pattern, handler) {
    await this.page.addInitScript(() => Object.defineProperty(navigator, 'serviceWorker', { value: undefined }));
    await this.page.route(pattern, handler);
  }
  /** A device that is still drawing when the browser has already gone back. Call it before the page is opened. */
  async slowDown() {
    await this.page.addInitScript(() => {
      const { go } = History.prototype;
      History.prototype.go = function (steps) {
        go.call(this, steps);
        for (const end = performance.now() + 200; performance.now() < end;);
      };
    });
  }
  /** Bodies of everything the page has sent to addresses ending like this. */
  sent(end) {
    return this.requests.filter(request => new URL(request.url()).pathname.endsWith(end)).map(request => request.postDataJSON());
  }

  // ── on the page ──

  /** Opens an address of the trial page. The entry before it stands for the home page. */
  async visit(search) {
    await this.page.goto(`${base}/dev/flow`);
    await this.page.goto(`${base}/dev/flow${search}`);
  }
  async openRoom(more = '') {
    await this.visit(`?room=${this.code}${more}`);
    await this.until('connection', 'ready');
  }
  field(name) {
    return this.page.getByTestId(name);
  }
  read(name) {
    return this.field(name).textContent();
  }
  until(name, wanted, timeout = 10_000) {
    return this.field(name).filter({ hasText: wanted }).waitFor({ timeout });
  }
  async tap(...names) {
    for (const name of names) await this.field(name).tap();
  }
  /** At the speed of a finger: the page has long reacted to the first tap when the second one comes. */
  async doubleTap(name) {
    await this.tap(name);
    await this.page.waitForTimeout(150);
    await this.tap(name);
  }
  /** Does something with the buttons of the page, up to the end of everything that is played. Returns what was played. */
  async act(authored) {
    const action = await this.offered(authored);
    for (const id of action.cardIds ?? [action.cardId ?? []].flat()) await this.tap(`card-${id}`);
    if (action.type === 'accuse') {
      for (const name of ['culpritId', 'methodId', 'motiveId']) await this.field(name).selectOption(action[name]);
      await this.tap('accuse');
    } else {
      await this.tap(JSON.stringify(action));
    }
    return this.watch();
  }
  /** Waits for the reply, which takes a resend after 20 seconds if it gets lost, and ends every moment that follows. */
  async watch() {
    await this.until('busy', '空闲', 30_000);
    await this.page.waitForTimeout(50);
    const before = (await this.read('played')).length;
    while (await this.read('moment') !== '无') await this.tap('done');
    return (await this.read('played')).slice(before).trim();
  }

  unexpected() {
    return this.problems.filter(text => !this.expected.some(pattern => pattern.test(text)));
  }
  /** Everything the page says about itself, for when something goes wrong. */
  report() {
    return this.page.locator('output').evaluateAll(fields => fields.map(({ dataset, textContent }) => `${dataset.testid}: ${textContent}`).join(' | '));
  }
}

/**
 * `host(...played)`: a player who has opened a room and played that far, and is not on the page yet.
 * `guest(host)`: another one, who has only been given the address. `is(what, ok)`: a check.
 */
const SCENARIOS = {
  async taps({ host, is }) {
    const player = await host(...start, visit('sc_1'));
    await player.openRoom();
    const [one, two] = [inspect('hs_101'), inspect('hs_102')].map(action => JSON.stringify(action));
    await player.page.evaluate(names => {
      for (const name of names) document.querySelector(`[data-testid='${name}']`).click();
    }, [one, one, two, one, two]);
    await player.watch();
    is('five hasty taps on two buttons are two requests', player.sent('/case').length === 2, JSON.stringify(player.sent('/case')));
    is('both had an effect', await player.field('card-ev_01').isVisible() && await player.field('card-ev_02').isVisible());
  },

  async 'lost reply'({ host, is }) {
    const player = await host(...start, visit('sc_1'));
    let calls = 0;
    await player.intercept('**/case', route => {
      calls += 1;
      // The server gets the first one and acts on it, but the page never hears back.
      return calls > 1 ? route.continue() : route.fetch().then(() => {});
    });
    await player.openRoom();
    const played = await player.act(inspect('hs_101'));
    const [first, second, ...more] = player.sent('/case');
    is('sent twice under one id', first.requestId === second?.requestId && more.length === 0);
    is('the find is still celebrated', played.includes('cards'), played);
  },

  async offline({ host, is }) {
    const player = await host(...start, visit('sc_1'));
    player.expected.push(UNREACHABLE);
    await player.openRoom();
    await player.context.setOffline(true);
    await player.tap(JSON.stringify(inspect('hs_101')));
    await player.until('connection', 'reconnecting');
    is('the page says that it is trying', true);
    await player.until('notice', '网络不通');
    is('the player is told that nothing came of the tap', await player.read('moment') === '无');
    await player.context.setOffline(false);
    await player.until('connection', 'ready');
    is('the page comes back by itself', true);
    is('and the tap works again', (await player.act(inspect('hs_101'))).includes('cards'));
  },

  async 'waking up'({ host, is }) {
    const player = await host(...start);
    await player.openRoom();
    const turn = visibility => player.page.evaluate(value => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, visibility);
    await turn('hidden');
    await player.play(visit('sc_1'));
    const stream = player.page.waitForRequest(request => request.url().includes('/events?stream='));
    await turn('visible');
    await stream;
    is('there is a new stream', true);
    await player.field(JSON.stringify(inspect('hs_101'))).waitFor();
    is('and what happened meanwhile', true);
  },

  async 'back key'({ host, is }) {
    const player = await host(...start);
    await player.openRoom();
    await player.page.waitForTimeout(500);
    player.requests.length = 0;
    await player.tap('go-talk', 'go-ch_a', 'go-ch_b', 'layer-settings', 'layer-card');
    const places = [await player.read('place')];
    while (places.at(-1) !== 'map map' && places.length < 9) {
      await player.page.goBack();
      places.push(await player.read('place'));
    }
    is('layer, layer, screen, list, map', places.join() === 'talk person ch_b settings card,talk person ch_b settings,talk person ch_b,talk talk,map map', places.join());

    await player.tap('go-sc_1', 'go-file', 'layer-card', 'go-talk');
    await player.until('place', /^talk talk$/);
    await player.doubleTap('back');
    is('a double tap on the back button is one step, past the layer that was left', await player.read('place') === 'file file', await player.read('place'));
    await player.tap('go-map');
    await player.until('place', 'map map');
    await player.tap('layer-settings');
    await player.doubleTap('close-settings');
    await player.tap('back');
    await player.page.waitForTimeout(500);
    is('neither a double tap on a layer nor the back button leaves the map', await player.read('place') === 'map map');

    // Next may be fetching the page behind the visible link meanwhile, which has no room in its address.
    const asked = player.requests.map(request => request.url()).filter(url => /\/api\/|room=/.test(url));
    is('no step asks the server for anything', asked.length === 0, asked.join());
    await player.page.goBack();
    await player.field('create').waitFor();
    is('the back key does, and leads out of the room', true);
  },

  async 'back key while something is played'({ host, is }) {
    const player = await host(...start, visit('sc_1'));
    await player.openRoom();
    await player.tap('go-sc_1');
    await player.tap(JSON.stringify(inspect('hs_101')));
    await player.until('moment', 'lines');
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      await player.page.goBack();
      await player.page.waitForTimeout(300);
      seen.push(`${await player.read('moment')} ${await player.read('place')}`);
    }
    is('it ends that first, one thing after the other', seen.join() === 'cards map scene sc_1,tip map scene sc_1,无 map scene sc_1,无 map map', seen.join());

    await player.tap('go-sc_2');
    await player.act(inspect('hs_102'));
    await player.page.goBack();
    await player.page.waitForTimeout(300);
    is('what was ended by a tap leaves no step behind', await player.read('place') === 'map map', await player.read('place'));
    await player.page.goBack();
    await player.field('create').waitFor();
    is('nor on the way out of the room', true);
  },

  async reload({ host, is }) {
    const player = await host(...start, visit('sc_1'));
    await player.openRoom();
    await player.tap('go-sc_1');
    await player.until('picture', '好了');
    await player.tap('layer-settings');
    await player.page.reload();
    await player.until('place', 'map scene sc_1 settings');
    is('the same screen, the same layer', await player.read('moment') === '无');
    // Loading the page again would be the end of it: whatever is being said or played would be gone.
    player.expected.push(UNREACHABLE);
    await player.context.setOffline(true);
    await player.page.goBack();
    await player.until('place', /^map scene sc_1$/);
    await player.page.goBack();
    await player.page.waitForTimeout(500);
    is('and the same way back, also without a connection', await player.read('place') === 'map map');
  },

  async link({ host, is }) {
    const player = await host(...start);
    await player.openRoom('#s=person&id=ch_a&l=settings');
    is('it opens screen and layer', await player.read('place') === 'talk person ch_a settings', await player.read('place'));
    await player.tap('close-settings');
    await player.until('place', /^talk person ch_a$/);
    await player.page.goBack();
    await player.until('place', 'map map');
    is('below them lies the map', true);
    await player.openRoom('#s=scene&id=sc_3');
    is('a locked place is not entered by its address', await player.read('place') === 'map map');
  },

  async 'link into a room that goes on'({ host, is }) {
    const player = await host(...ACT1);
    await player.slowDown();
    await player.openRoom('&auto#s=scene&id=sc_1');
    // By somebody else. Nobody has touched this page yet, so there is no way back below the open place.
    for (const [from, to] of [['act1', 'interlude'], ['interlude', 'act2']]) {
      await player.play({ type: 'advance', from });
      await player.until('stage', to);
    }
    await player.until('place', 'map map');
    await player.tap('go-file');
    await player.until('place', 'file file');
    await player.tap('go-map');
    await player.until('place', 'map map');
    is('the map can be reached, and everything from there', true);
    await player.page.goBack();
    await player.field('create').waitFor();
    is('and the way back is the shortest', true);
  },

  async together({ host, guest, is }) {
    const player = await host(...ACT1);
    await player.openRoom();
    const other = await guest(player);
    other.expected.push(/401/);
    await other.until('connection', 'signed_out');
    await other.tap('join');
    await other.until('connection', 'ready');
    await player.until('news', '顾平加入了调查');
    is('joining is told', true);
    is('a newcomer is not told the past', await other.read('news') === '无' && await other.read('moment') === '无');

    await other.act({ type: 'link', deductionId: 'dd_01', cardIds: ['ev_03', 'ev_04'] });
    await player.tap(JSON.stringify({ type: 'advance', from: 'act1' }));
    await Promise.all([player, other].map(one => one.until('moment', 'stage')));
    is('the curtain falls for both, over the old stage', await player.read('stage') === 'act1' && await other.read('stage') === 'act1');
    await other.tap('go-file', 'swap');
    await other.until('stage', 'interlude');
    await other.until('place', 'map map');
    is('behind it the new stage starts at the map', await other.read('moment') === 'stage');
    await Promise.all([player.watch(), other.watch()]);
    const curtains = async one => (await one.read('played')).match(/stage/g).length;
    is('once for each', await curtains(player) === 1 && await curtains(other) === 1);

    await player.tap('kick-顾平');
    await other.until('connection', 'signed_out');
    is('who is sent away notices at once', await other.field('join').isVisible());
  },

  async question({ host, is }) {
    const player = await host(...start, meet('ch_a'));
    // While the server is still busy with the answer.
    player.expected.push(/429/);
    // The connection breaks in the middle of the first answer.
    await player.page.addInitScript(() => {
      const real = window.fetch;
      window.fetch = async (url, init) => {
        const response = await real(url, init);
        if (!String(url).endsWith('/case/ask')) return response;
        window.fetch = real;
        const reader = response.body.getReader();
        return new Response(new ReadableStream({
          async pull(controller) {
            const { value } = await reader.read();
            if (!new TextDecoder().decode(value).includes('delta')) return controller.enqueue(value);
            void reader.cancel();
            controller.error(new TypeError('network error'));
          },
        }));
      };
    });
    await player.openRoom('#s=person&id=ch_a');
    const before = Number(await player.read('thread'));
    await player.field('question').fill('今天的天气怎么样？');
    await player.tap('ask');
    await player.until('answer', '说不清楚。', 30_000);
    await player.until('busy', '空闲');
    const ids = player.sent('/case/ask').map(({ requestId }) => requestId);
    is('a broken answer is fetched again under the same id', ids.length > 1 && new Set(ids).size === 1, `${ids.length} requests`);
    is('it is in the record once', Number(await player.read('thread')) === before + 2, `${before} → ${await player.read('thread')}`);
    await player.page.waitForFunction(() => document.querySelector('[data-testid=question]').value === '');
    is('the input is ready for the next one', true);
  },

  async 'own lines'({ host, is }) {
    const player = await host(...start, meet('ch_a'), meet('ch_b'));
    let delay = 0;
    await player.intercept('**/case/ask', route => new Promise(resolve => { setTimeout(resolve, delay); }).then(() => route.continue()));
    await player.openRoom();
    const ask = async (person, words) => {
      await player.tap(`go-${person}`);
      await player.field('question').fill(words);
      await player.tap('ask');
    };
    await ask('ch_a', '你什么时候到场的？');
    await player.until('told', '到场时间');
    is('a screen plays the lines, and nothing else is played', await player.read('moment') === '无');
    await player.tap('told-done');
    await player.until('moment', 'cards');
    is('the rest comes afterwards', true);
    await player.tap('done');

    await ask('ch_a', '那只盒子呢？');
    await player.until('told', '盒子');
    await player.page.goBack();
    await player.until('moment', 'cards');
    is('also when the player leaves in the middle', await player.read('place') === 'map map');
    await player.tap('done');

    delay = 600;
    await ask('ch_b', '仓库里面有什么？');
    await player.page.goBack();
    is('a player who leaves before the answer is there', await player.read('moment') === '无');
    await player.until('moment', 'lines');
    await player.tap('done');
    is('gets all of it afterwards', await player.read('moment') === 'cards');
  },

  async 'a stage after an answer'({ host, is }) {
    const player = await host(...ACT1);
    await player.openRoom('#s=person&id=ch_a');
    await player.field('question').fill('今天的天气怎么样？');
    await player.tap('ask');
    await player.until('answer', /./, 30_000);
    await player.play({ type: 'advance', from: 'act1' });
    await player.until('answer', '说不清楚。', 30_000);
    await player.until('busy', '空闲');
    await player.page.waitForTimeout(1000);
    is('there is time to read it', await player.read('moment') === '无');
    await player.tap('told-done');
    await player.until('moment', 'stage');
    is('and no waiting after that', await player.read('stage') === 'act1');
  },

  async 'a stage before the answer'({ host, is }) {
    const player = await host(...ACT1);
    await player.openRoom('#s=person&id=ch_a');
    await player.field('question').fill('今天的天气怎么样？');
    await player.tap('ask');
    await player.until('answer', /./, 30_000);
    await player.tap(JSON.stringify({ type: 'advance', from: 'act1' }));
    await player.until('moment', 'stage');
    is('a player who goes on does not have to wait for it', await player.read('busy') === '进行中');
    await player.tap('done');
    await player.until('stage', 'interlude');
    await player.until('busy', '空闲', 30_000);
    is('and is not interrupted by it either', await player.read('moment') === '无' && await player.read('notice') === '无', await player.read('notice'));
  },

  async 'a stage after a breakthrough'({ host, is }) {
    const player = await host(...ACT1.slice(0, -1));
    await player.openRoom('#s=person&id=ch_c');
    await player.tap('card-ev_04', 'break-st_07');
    await player.until('moment', 'effect');
    await player.play({ type: 'advance', from: 'act1' });
    await player.page.waitForTimeout(500);
    await player.tap('done');
    await player.field('told').filter({ hasNotText: '无' }).waitFor();
    is('the lines follow the effect', await player.read('moment') === '无' && await player.read('stage') === 'act1');
    await player.tap('told-done');
    await player.until('moment', 'stage');
    is('and the stage follows the lines', true);
  },

  async 'new things'({ host, is }) {
    const player = await host(...start);
    await player.openRoom();
    is('the beginning is no news', await player.read('unseen') === 'map: talk: file: board:', await player.read('unseen'));
    await player.act(visit('sc_1'));
    await player.act(inspect('hs_101'));
    await player.tap('go-evidence');
    is('a find is marked until the file has been read', (await player.read('unseen')).includes('file:ev_01'), await player.read('unseen'));
    await player.tap('go-map');
    await player.until('unseen', 'file: board:');
    await player.page.reload();
    await player.until('unseen', 'file: board:');
    is('and stays read after a reload', true);
  },

  async 'whole case'({ host, is }) {
    const player = await host();
    await player.openRoom();
    const played = [];
    for (const action of [...ACT1, ...ACT2, ...WIN]) played.push(await player.act(action));
    is('from the first page to the last', await player.read('stage') === 'epilogue', await player.read('stage'));
    is('the ending follows the last words', played.at(-1) === 'lines effect ending', played.at(-1));
    is('every change of stage is played once', played.join(' ').match(/stage/g).length === 6, played.join(' '));
    await player.page.reload();
    await player.until('stage', 'epilogue');
    is('nothing is played again after a reload', await player.read('moment') === '无');
  },
};

async function run(browser, engine, title) {
  const is = (what, ok, detail) => check(`${engine}, ${title}: ${what}`, ok, detail);
  const players = [];
  const enter = async () => {
    const player = new Player(await open(browser, 'ipad-h'));
    // The limits per address would otherwise count all scenarios as one player.
    await player.context.setExtraHTTPHeaders({ 'x-forwarded-for': randomUUID() });
    players.push(player);
    return player;
  };
  const host = async (...played) => {
    const player = await enter();
    await player.createRoom();
    await player.play(...played);
    return player;
  };
  const guest = async ({ code }) => {
    const player = await enter();
    await player.visit(`?room=${code}`);
    return player;
  };
  try {
    await SCENARIOS[title]({ host, guest, is });
    const problems = players.flatMap(player => player.unexpected());
    is('no errors on the page', problems.length === 0, problems.join('\n'));
  } catch (error) {
    is('gets to its end', false, [error.message, ...await Promise.all(players.map(player => player.report()))].join('\n'));
  }
  await Promise.all(players.map(({ context }) => context.close()));
}

const picked = names => (names.some(name => options.includes(name)) ? names.filter(name => options.includes(name)) : names);
const serve = (...args) => spawnSync(process.execPath, [path.resolve(import.meta.dirname, '../dev/serve.mjs'), slot, ...args], { stdio: 'inherit' }).status === 0;

if (slot && !serve('MM_FAKE_LLM=slow', ...options.filter(option => option === '--prod'))) process.exit(1);
try {
  await eachBrowser(picked(['chrome', 'webkit']), async (browser, engine) => {
    const queue = picked(Object.keys(SCENARIOS));
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let title = queue.shift(); title; title = queue.shift()) await run(browser, engine, title);
    }));
  });
} finally {
  if (slot) serve('--stop');
}
finish();
