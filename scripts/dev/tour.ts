// Plays a compiled case from beginning to end without a mistake and takes a picture of every screen on the way. For
// reviewers who may know the story, and with an instance started with MM_WORDLESS=1 for everybody else.
//
//   node scripts/dev/tour.ts w17 <caseId> [--sizes ipad-h,phone-v]
//
// Needs `node scripts/dev/serve.mjs w17` running. Writes .asset-runs/tour/<caseId>/<size>/<NN>-<what>.png, without the
// words into <caseId>-wordless, and index.json, which says what each picture shows. iPad sizes are taken in WebKit, the
// others in Chrome. Prints counts and codes only, never authored text.

import fs from 'node:fs';
import path from 'node:path';

import type { Browser } from 'playwright-core';
import type { CaseStage } from '../../types/case.ts';

import { isInvestigating } from '../../lib/case-engine/index.ts';
import { Game } from '../../tests/support/game.ts';
import { SIZES, eachBrowser, open, settle } from './browser.mjs';
import { RemoteRoom, caseFile, isWordless } from './room.ts';
import { route } from './route.ts';
import { isSlot } from './slots.mjs';

type Size = keyof typeof SIZES;

const ROOT = path.resolve(import.meta.dirname, '../..');
const [slot, caseId, ...rest] = process.argv.slice(2);
const sizes = (rest.includes('--sizes') ? rest[rest.indexOf('--sizes') + 1] : 'ipad-h,phone-v').split(',') as Size[];
if (!isSlot(slot) || !caseId) {
  console.error('usage: tour.ts wN <caseId> [--sizes ipad-h,phone-v]');
  process.exit(2);
}
const file = caseFile(caseId);
const wordless = await isWordless(slot, file);
const folder = path.join(ROOT, '.asset-runs/tour', wordless ? `${caseId}-wordless` : caseId);
fs.rmSync(folder, { recursive: true, force: true });

/** The lamp of the opening is lit, and the shelf comes into view. */
const LAMP_MS = 3000;
const PAGES_AT_ONCE = 3;

const engineOf = (size: Size): string => (size.startsWith('ipad') || size === 'split' ? 'webkit' : 'chrome');
const problems = new Set<string>();
/** The text of an error may quote the story. */
const kindOf = (problem: string): string => (/hydrat/i.test(problem) ? 'hydration mismatch' : /^(console|exception)/.test(problem) ? 'error in the console' : problem);

/** `url`: another page than the room. */
interface Shot { name: string; query: string; url?: string }

/** Plays the case in a room of its own and takes the same pictures in each of its sizes. */
class Tour {
  readonly index: { file: string; shows: string }[] = [];
  private readonly game = new Game(file);
  private readonly browser: Browser;
  private readonly sizes: Size[];
  private readonly room: RemoteRoom;

  constructor(browser: Browser, sizes: Size[], room: RemoteRoom) {
    this.browser = browser;
    this.sizes = sizes;
    this.room = room;
  }

  async play(): Promise<void> {
    await this.shoot({ name: 'home', query: '', url: new URL('/', this.room.url).href });
    let shown: CaseStage | null = null;
    for (const { stage, action } of route(file)) {
      if (stage !== shown) await this.shoot({ name: isInvestigating(stage) ? `${stage}-map` : stage, query: '' });
      else if (stage === 'showdown') await this.shoot({ name: `showdown-${this.game.state.showdownRound + 1}`, query: '' });
      shown = stage;
      if (action.type === 'advance' && isInvestigating(stage)) await this.shootFindings(stage);
      this.game.do(action);
      await this.room.play(action);
      if (action.type === 'visit') await this.shoot({ name: action.sceneId, query: `#s=scene&id=${action.sceneId}` });
      if (action.type === 'meet') await this.shoot({ name: action.characterId, query: `#s=person&id=${action.characterId}` });
    }
    await this.shoot({ name: 'epilogue', query: '' });
  }

  /** Everything there is to see once an act has nothing left to find. In the last act every single piece as well. */
  private async shootFindings(stage: CaseStage): Promise<void> {
    const { evidence, deductions } = this.game.view(null);
    await this.shoot(
      { name: `${stage}-done-map`, query: '' }, { name: `${stage}-lineup`, query: '#s=talk' }, { name: `${stage}-help`, query: '#s=help' }, { name: `${stage}-board`, query: '#s=board' },
      ...['evidence', 'statements', 'people', 'timeline'].map(tab => ({ name: `${stage}-file-${tab}`, query: `#s=file&tab=${tab}` })),
      ...(stage === 'act2' || !file.interlude ? [
        ...evidence.map(({ id }) => ({ name: id, query: `#s=file&tab=evidence&id=${id}` })),
        ...deductions.map(({ id }) => ({ name: id, query: `#s=board&id=${id}` })),
      ] : []),
    );
  }

  /** All of them show the room as it is now. */
  private async shoot(...shots: Shot[]): Promise<void> {
    const numbered = shots.map(shot => {
      const name = `${String(this.index.length + 1).padStart(2, '0')}-${shot.name}.png`;
      this.index.push({ file: name, shows: shot.query || shot.name });
      return { ...shot, file: name };
    });
    for (const size of this.sizes) {
      const queue = [...numbered];
      await Promise.all(Array.from({ length: Math.min(PAGES_AT_ONCE, queue.length) }, () => this.work(size, queue)));
    }
  }

  /** One page, which takes one picture after the other until none is left. */
  private async work(size: Size, queue: (Shot & { file: string })[]): Promise<void> {
    const view = await open(this.browser, size, { state: this.room.session() });
    let seen = 0;
    for (let shot = queue.shift(); shot; shot = queue.shift()) {
      // Another part behind the # alone would not load the page again.
      await view.page.goto('about:blank');
      await view.page.goto((shot.url ?? this.room.url) + shot.query, { waitUntil: 'load', timeout: 90_000 });
      await settle(view.page);
      const lamp = view.page.getByRole('button', { name: '点灯' });
      if (await lamp.isVisible()) {
        await lamp.tap();
        await settle(view.page, LAMP_MS);
      }
      await view.page.screenshot({ path: path.join(folder, size, shot.file) });
      const scrolls = await view.page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
      if (scrolls) problems.add(`${size} ${shot.name}: the whole page scrolls`);
      for (const problem of view.problems.slice(seen)) problems.add(`${size} ${shot.name}: ${wordless ? problem : kindOf(problem)}`);
      seen = view.problems.length;
    }
    await view.close();
  }
}

for (const size of sizes) fs.mkdirSync(path.join(folder, size), { recursive: true });
let screens = 0;
await eachBrowser([...new Set(sizes.map(engineOf))], async (browser, engine) => {
  const tour = new Tour(browser, sizes.filter(size => engineOf(size) === engine), await RemoteRoom.open(slot, caseId));
  await tour.play();
  screens = tour.index.length;
  fs.writeFileSync(path.join(folder, 'index.json'), JSON.stringify(tour.index, null, 1));
});
console.log(`${caseId}: ${screens} screens in ${sizes.length} sizes, ${problems.size} problems`);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.size) process.exitCode = 1;
