// Is what a ring on a document reveals in sight at once? Opens every document with a detail to find, of all cases, in both
// browser engines and at every size, and goes the way a player goes: a mark leads to a ring that lies below the edge, a tap
// on the ring brings up a chit, and its button writes the words on the tag. Nothing of the chit may be off the screen or
// under something else, and the ring stays in sight.
//
//   node scripts/dev/serve.mjs w7
//   node scripts/e2e/documents.ts w7 [--sizes phone-v,tab-v] [--engines chrome] [--fs 1.3]
//
// The room is one of the development case, but what the page hears of it is rewritten on the way: its evidence is that of
// all the cases, as long as it really is and without its words. `--fs` is the text size of the player: with larger letters
// the words on the chit may have to be scrolled, the rest holds. A picture of whatever is wrong goes to
// .asset-runs/screens/documents/.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import type { Page } from 'playwright-core';

import type { ActionResponse, CaseRequest, CaseView, EvidenceView, Id } from '../../types/case.ts';

import { listCases } from '../../lib/cases/registry.ts';
import { wordless } from '../../lib/cases/wordless.ts';
import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { SIZES, eachBrowser, open, settle } from '../dev/browser.mjs';
import { RemoteRoom } from '../dev/room.ts';
import { route } from '../dev/route.ts';
import { isSlot } from '../dev/slots.mjs';

const PICTURES = path.resolve(import.meta.dirname, '../../.asset-runs/screens/documents');
/** Also an iPad held upright, with every bar that Safari has. */
const ALL_SIZES: Record<string, number[]> = { ...SIZES, 'ipad-tab-v': [768, 950] };

const { positionals: [slot], values } = parseArgs({
  allowPositionals: true,
  options: { sizes: { type: 'string' }, engines: { type: 'string', default: 'chrome,webkit' }, fs: { type: 'string', default: '1' } },
});
if (!isSlot(slot)) {
  console.error('usage: documents.ts wN [--sizes phone-v,tab-v] [--engines chrome,webkit] [--fs 1.3]');
  process.exit(2);
}
const sizes = values.sizes?.split(',') ?? Object.keys(ALL_SIZES), fontScale = Number(values.fs);

/** What can be found on the documents, by the id of the detail. The page only hears of it after it has asked. */
const revealed = new Map<Id, string>();
const documents = listCases().filter(({ file }) => file.id !== miniCase.id).flatMap(({ file }) => wordless(file).evidence.flatMap(({ id, name, kind, brief, text, document, examine }): EvidenceView[] => {
  if (!document || !examine?.length) return [];
  const idIn = (own: Id) => `${file.id}-${own}`;
  for (const point of examine) revealed.set(idIn(point.id), point.text);
  return [{ id: idIn(id), kind: 'evidence', title: name, brief, category: kind, text, document, points: examine.map(point => ({ id: idIn(point.id), label: point.label })) }];
}));

/** Runs in the page: why a player cannot see all of this element. */
function hiddenBy(selector: string): string | undefined {
  const element = document.querySelector(selector);
  if (!element) return 'missing';
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect(), inset = [0.08, 0.5, 0.92];
  if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return `off the screen: ${[left, top, right, bottom].map(Math.round).join()}`;
  const isCovered = inset.some(x => inset.some(y => !element.contains(document.elementFromPoint(left + width * x, top + height * y))));
  return isCovered ? 'covered' : undefined;
}

const RING = '.readable .ringed', MARK = '.rings-below', CHIT = '.readable > .finding', DONE = `${CHIT} .text-button`, WRITTEN = '.just-noted dt';

/** Taps the middle of something, without scrolling to it first as Playwright would. */
async function tap(page: Page, selector: string): Promise<void> {
  const { x, y, width, height } = (await page.locator(selector).first().boundingBox())!;
  await page.touchscreen.tap(x + width / 2, y + height / 2);
}

async function problemsOf(page: Page): Promise<string[]> {
  const found: string[] = [];
  const expect = async (what: string, selector: string) => {
    const hidden = await page.evaluate(hiddenBy, selector);
    if (hidden) found.push(`${what} ${hidden}`);
  };
  if (await page.evaluate(hiddenBy, RING)) {
    await expect('mark', MARK);
    const { height = 0 } = await page.locator(MARK).boundingBox() ?? {};
    if (height < 44) return [...found, `mark only ${Math.round(height)} px high`];
    await tap(page, MARK);
    await settle(page, 700);
  }
  await expect('ring before', RING);
  await tap(page, RING);
  await page.locator(DONE).waitFor({ timeout: 8000 });
  await settle(page, 700);
  await expect('ring', RING);
  await expect('chit', CHIT);
  await expect('button', DONE);
  const rest = await page.locator(`${CHIT} .scroll-fade`).evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight);
  if (rest > 2 && fontScale <= 1) found.push(`${rest} px of its words have to be scrolled to`);
  if (found.length) return found;
  await tap(page, DONE);
  await page.locator(WRITTEN).waitFor({ timeout: 8000 });
  await settle(page, 500);
  await expect('words on the tag', WRITTEN);
  return found;
}

const room = await RemoteRoom.open(slot, miniCase.id), steps = route(miniCase);
await room.play(...steps.slice(0, steps.findIndex(({ stage }) => stage === 'act1') + 1).map(({ action }) => action));
fs.rmSync(PICTURES, { recursive: true, force: true });
fs.mkdirSync(PICTURES, { recursive: true });

let looks = 0, problems = 0;
const report = (problem: string) => {
  problems += 1;
  console.log(problem);
};
await eachBrowser(values.engines.split(','), async (browser, engine) => {
  const { page, problems: errors, close } = await open(browser, 'phone-v', { state: room.session() });
  const seen = new Set<Id>();
  let view: CaseView | undefined;
  const rewritten = (): CaseView => ({ ...view!, evidence: documents.map(item => ({ ...item, points: item.points.map(point => ({ ...point, ...(seen.has(point.id) && { text: revealed.get(point.id) }) })) })) });
  await page.addInitScript(scale => localStorage.setItem('mm:settings', JSON.stringify({ tips: false, fontScale: scale })), fontScale);
  await page.route('**/api/room/*/state', async answer => {
    view = await (await answer.fetch()).json() as CaseView;
    await answer.fulfill({ json: rewritten() });
  });
  await page.route('**/api/room/*/case', async answer => {
    const { action } = answer.request().postDataJSON() as CaseRequest;
    if (action.type !== 'examine') return answer.abort();
    seen.add(action.pointId);
    await answer.fulfill({ json: { outcome: { result: 'ok', lines: [], gained: [], unlockedScenes: [] }, view: rewritten() } satisfies ActionResponse });
  });
  for (const size of sizes) {
    const [width, height] = ALL_SIZES[size];
    await page.setViewportSize({ width, height });
    seen.clear();
    await page.goto(`${room.url}#s=file&tab=evidence`, { waitUntil: 'load', timeout: 90_000 });
    await page.reload({ waitUntil: 'load', timeout: 90_000 });
    await settle(page);
    for (const { id } of documents) {
      await page.evaluate(hash => { location.hash = hash; }, `s=file&tab=evidence&id=${id}`);
      await page.locator(RING).first().waitFor({ timeout: 20_000 });
      await settle(page, 600);
      looks += 1;
      const found = await problemsOf(page).catch((error: Error) => [error.message.split('\n')[0]]);
      if (!found.length) continue;
      report(`${id} ${size} ${engine}: ${found.join('; ')}`);
      await page.screenshot({ path: path.join(PICTURES, `${id}-${size}-${engine}.png`) });
    }
  }
  for (const error of new Set(errors)) report(`${engine}: ${error}`);
  await close();
});

console.log(`${looks} documents looked at, ${problems} problems`);
process.exit(problems ? 1 : 0);
