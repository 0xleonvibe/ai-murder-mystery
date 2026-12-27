// The line about what the others do, on every screen and in every size: it lies on nothing that can be pressed or has to
// be read, however long it is, and a finger goes through it. Nothing comes while a layer is open, and whoever is in the
// middle of something is asked along instead of being taken away. The note to whoever has to lead from now on, before the
// case has begun, is measured in the same way.
//
//   node scripts/e2e/news.mjs w17 [--case mini-case] [--sizes ipad-tab,…] [--engines chrome,webkit] [--shots <folder>]
//
// The others are players without a browser. With `--case storm-mansion` the slot needs MM_WORDLESS=1.

import { check, finish } from '../../tests/support/check.ts';
import { launch, open, settle } from '../dev/browser.mjs';
import { RemoteRoom, caseFile } from '../dev/room.ts';
import { route } from '../dev/route.ts';
import { isSlot } from '../dev/slots.mjs';

const [slot, ...rest] = process.argv.slice(2);
const option = (name, fallback) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : fallback);
if (!isSlot(slot)) {
  console.error('usage: news.mjs wN [--case <id>] [--sizes ipad-tab,…] [--engines chrome,webkit] [--shots <folder>]');
  process.exit(2);
}
const caseId = option('--case', 'mini-case'), shots = option('--shots');
const file = caseFile(caseId), steps = route(file);
const actionsOf = (...stages) => steps.filter(({ stage }) => stages.includes(stage)).map(({ action }) => action);
/** Longer than any of them takes to appear. */
const NEWS_MS = 4000;

/** The longest that is told of people with ordinary names. */
const LONGEST = '沈砚掉线了，林晚带队';
/** On the note, which may have two lines: a name as long as it is ever told. */
const LONGEST_NOTE = '欧阳明月明掉线了，先由你带队';

/** What a strip as long as its place allows would cover, or the note, and what a finger meets in the middle of it. */
function measure([area, line, longest]) {
  const words = document.querySelector(line);
  // A strip goes no further than its place, whatever is written on it.
  words.textContent = line === area ? longest : '沈'.repeat(80);
  const strip = document.querySelector(area).getBoundingClientRect();
  const covered = [...document.querySelectorAll('button, a, input, h1, h2, h3, [role=tab], .slip')].filter(element => {
    if (element.closest('.ticker, .toast, .sr-only, [inert]')) return false;
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    const [x1, x2] = [Math.max(strip.left, left), Math.min(strip.right, right)], [y1, y2] = [Math.max(strip.top, top), Math.min(strip.bottom, bottom)];
    if (width <= 1 || height <= 1 || x2 - x1 <= 1 || y2 - y1 <= 1 || getComputedStyle(element).visibility !== 'visible') return false;
    // A picture that can be touched anywhere is no control, and what is under the plate is out of reach in any case.
    const isSurface = width * height > innerWidth * innerHeight / 5;
    return !isSurface && (element.closest('.plate') || !document.elementFromPoint((x1 + x2) / 2, (y1 + y2) / 2)?.closest('.plate'));
  });
  const goesThrough = !document.elementFromPoint(strip.left + strip.width / 3, strip.top + strip.height / 2)?.closest('.ticker, .toast');
  words.textContent = longest;
  return {
    covered: covered.map(element => element.getAttribute('aria-label') || element.className || element.localName),
    isInside: strip.left >= 0 && strip.right <= innerWidth && strip.top >= 0,
    goesThrough,
    missing: words.scrollWidth - words.clientWidth,
  };
}

async function visit(browser, engine, size) {
  const is = (screen, what, ok, detail) => check(`${engine} ${size} ${screen}: ${what}`, ok, detail);
  const host = await RemoteRoom.open(slot, caseId);
  const leave = host.listen();
  const left = actionsOf('briefing', 'prologue', 'act1', 'interlude', 'act2'), last = left.pop();
  await host.play(...left.splice(0, left.findIndex(({ type }) => type === 'ask')));
  const guest = await host.invite('顾平');
  const { page, problems, close } = await open(browser, size, { state: guest.session() });
  const strip = page.locator('.ticker-paper');

  const go = async hash => {
    // Another part of the same address would not load the page again.
    await page.goto('about:blank');
    await page.goto(guest.url + hash);
    await settle(page);
  };
  const comes = () => strip.waitFor({ timeout: NEWS_MS }).then(() => true, () => false);
  const look = async (screen, somethingHappens) => {
    await somethingHappens?.();
    if (!await comes()) return is(screen, 'something is told', false);
    await page.waitForTimeout(600);
    const { covered, isInside, goesThrough, missing } = await page.evaluate(measure, ['.ticker-slot', '.ticker-paper > span', LONGEST]);
    if (shots) await page.screenshot({ path: `${shots}/${engine}-${size}-${screen.replace(' ', '-')}.png` });
    is(screen, 'nothing lies under it', !covered.length && isInside, covered.join(' | '));
    is(screen, 'fingers go through', goesThrough);
    is(screen, `there is room for 「${LONGEST}」`, missing <= 0, `${missing} px are missing`);
  };
  /** The host plays on until something is worth telling. */
  const playOn = async hash => {
    for (let action = left.shift(); action; action = left.shift()) {
      await host.play(action);
      if (await comes()) return;
      // The next act: this player comes back to the same screen in it.
      if (action.type === 'advance' && left[0]?.type !== 'advance') await go(hash);
    }
  };

  const { suspects, scenes, evidence } = await host.view();
  const screens = {
    map: '', scene: `#s=scene&id=${scenes.find(({ visited }) => visited).id}`, talk: '#s=talk', person: `#s=person&id=${suspects.find(({ met }) => met).id}`,
    evidence: '#s=file&tab=evidence', people: '#s=file&tab=people', board: '#s=board', help: '#s=help',
  };
  for (const [screen, hash] of Object.entries(screens)) {
    await go(hash);
    await look(screen, () => playOn(hash));
  }

  const layer = `#s=file&tab=evidence&id=${evidence[0].id}`;
  await go(layer);
  await host.invite('林晚');
  is('layer', 'nothing is told over it', !await comes());
  await page.keyboard.press('Escape');
  is('layer', 'but as soon as it is closed', await comes());

  await host.play(...left.splice(0));
  await go(layer);
  await look('gone on', () => host.play(last));
  const follow = page.getByRole('button', { name: '跟上' }), { width = 0, height = 0 } = await follow.boundingBox() ?? {};
  is('gone on', 'the way after the others can be pressed', width >= 44 && height >= 44, `${width} x ${height}`);
  await follow.tap();
  is('gone on', 'and leads there', await page.locator('.accusation').waitFor({ timeout: 10_000 }).then(() => true, () => false));

  await go('');
  await look('accusation', () => host.invite('白露'));
  await host.play(...actionsOf('accusation'));
  await go('');
  const { statements, evidence: found } = await host.view(), [{ id, cardIds }] = file.showdown.rounds;
  await look('showdown', () => host.play({ type: 'refute', roundId: id, cardId: [...found, ...statements].find(card => !cardIds.includes(card.id)).id }));
  is('all', 'no errors', !problems.length, problems.join(' | '));
  await close();
  leave();
}

/** Any note will do, they all come to the same place. This one needs nobody to be away for a minute and a half. */
async function lobby(browser, engine, size) {
  const host = await RemoteRoom.open(slot, caseId);
  const { page, close } = await open(browser, size, { state: host.session() });
  await page.goto(host.url);
  await settle(page);
  await page.context().setOffline(true);
  await page.getByRole('button', { name: '翻开卷宗' }).tap();
  const note = page.locator('.toast-note');
  await note.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(700);
  const { covered, isInside } = await page.evaluate(measure, ['.toast-note', '.toast-note', LONGEST_NOTE]);
  if (shots) await page.screenshot({ path: `${shots}/${engine}-${size}-lobby.png` });
  check(`${engine} ${size} lobby: nothing lies under the note`, !covered.length && isInside, covered.join(' | '));
  await close();
}

for (const engine of option('--engines', 'chrome,webkit').split(',')) {
  const browser = await launch(engine);
  for (const size of option('--sizes', 'ipad-tab,phone-tab,iphone-tab,phone-h').split(',')) {
    await lobby(browser, engine, size);
    await visit(browser, engine, size);
  }
  await browser.close();
}
finish();
