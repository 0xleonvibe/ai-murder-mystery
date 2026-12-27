// Can a question of the board and everything in its slots be read? Takes the longest question, statements and names that a
// case may have, in both browser engines and at every size, while cards are being picked, tied together, explained and
// solved. No word may end in an ellipsis, be cut off, hang out of its paper or lie under something else. And as soon as an
// explanation is ticked, the seal that settles it has to be in sight.
//
//   node scripts/dev/serve.mjs w7
//   node scripts/e2e/board.ts w7 [--sizes phone-v,tab-v] [--engines chrome] [--phases explain]
//
// The room is real, a finished one of the development case, but what the page hears of it is rewritten on the way: every
// text is as long as it may be, and the first question is in the phase that is looked at. So this holds for all cases, also
// for those that are still being written. A picture of whatever is wrong goes to .asset-runs/screens/board/.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import type { Page } from 'playwright-core';

import type { CaseView, DeductionView, Id } from '../../types/case.ts';

import { isInvestigating } from '../../lib/case-engine/index.ts';
import { wordless } from '../../lib/cases/wordless.ts';
import { miniCase } from '../../tests/fixtures/mini-case.ts';
import { eachBrowser, open, settle } from '../dev/browser.mjs';
import { RemoteRoom } from '../dev/room.ts';
import { route } from '../dev/route.ts';
import { isSlot } from '../dev/slots.mjs';
import { whyHidden } from './hidden.ts';
import { resize, SCREENS } from './screens.ts';

const PICTURES = path.resolve(import.meta.dirname, '../../.asset-runs/screens/board');

/** In characters: what lib/case-engine/validate.ts allows. */
const LONGEST = { statement: 48, evidence: 10, fact: 14, question: 32, option: 60, reason: 80, conclusion: 90 };

/** `tried` and `ready`: the slots are full, and these cards have been tied together before or not. */
const PHASES = ['tried', 'ready', 'explain', 'solved'] as const;
type Phase = (typeof PHASES)[number];
type Kind = 'statements' | 'evidence' | 'facts';
const HANDS: Kind[][] = [
  ['statements', 'statements', 'statements'], ['statements', 'statements'],
  ['evidence', 'statements', 'facts'], ['facts', 'evidence', 'statements'], ['evidence', 'evidence'],
];

interface Scene {
  phase: Phase;
  hand: Kind[];
}

const { positionals: [slot], values } = parseArgs({
  allowPositionals: true,
  options: { sizes: { type: 'string' }, engines: { type: 'string', default: 'chrome,webkit' }, phases: { type: 'string' } },
});
if (!isSlot(slot)) {
  console.error('usage: board.ts wN [--sizes phone-v,tab-v] [--engines chrome,webkit] [--phases tried,ready,explain,solved]');
  process.exit(2);
}
const sizes = values.sizes?.split(',') ?? Object.keys(SCREENS);
const phases = PHASES.filter(phase => values.phases?.split(',').includes(phase) ?? true);

/** Placeholder text of so many characters, with a comma now and then. Another one for every `place`. */
function words(length: number, place: number): string {
  const blank = Array.from({ length }, (_, i) => (length <= LONGEST.fact ? '字' : i === length - 1 ? '。' : i % 11 === 10 ? '，' : '字')).join('');
  return wordless(blank, place);
}

/** What the page is told: the first question is in this phase, with these cards, and nothing could be longer. */
function stretch(view: CaseView, { phase, hand }: Scene): CaseView {
  const [first, ...others] = view.deductions, { id, core } = first, question = words(LONGEST.question, 0);
  const progress: Record<Phase, Partial<DeductionView>> = {
    tried: { status: 'open' },
    ready: { status: 'open' },
    explain: { status: 'linked', proof: cardsOf(view, hand), options: ['a', 'b', 'c'].map((option, i) => ({ id: option, text: words(LONGEST.option, i), ...(i === 1 && { wrong: words(LONGEST.reason, i) }) })) },
    solved: { status: 'solved', proof: cardsOf(view, hand), fact: { id: 'fc_x', title: words(LONGEST.fact, 0), text: words(LONGEST.conclusion, 0) } },
  };
  return {
    ...view,
    statements: view.statements.map((card, i) => ({ ...card, title: words(LONGEST.statement, i) })),
    evidence: view.evidence.map((card, i) => ({ ...card, title: words(LONGEST.evidence, i) })),
    facts: view.facts.map((card, i) => ({ ...card, title: words(LONGEST.fact, i) })),
    deductions: [{ id, core, question, slots: hand.length, ...progress[phase] } as DeductionView, ...others],
  };
}

/** One card of each kind, never the same one twice. */
const cardsOf = (view: CaseView, hand: Kind[]): Id[] => hand.map((kind, i) => view[kind][hand.slice(0, i).filter(other => other === kind).length].id);

/** Runs in the page. What is wrong with the words of the question, and with those of every card in a slot. */
function unreadable(): string[] {
  const found: string[] = [];
  const rowsOf = (words: Element) => {
    const range = document.createRange();
    range.selectNodeContents(words);
    return [...range.getClientRects()].filter(({ width }) => width > 2);
  };
  /** What is drawn there. A key can be touched a little beyond its edges as well. */
  const seenAt = (x: number, y: number) => document.elementsFromPoint(x, y).find(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  });
  const isCovered = (rows: DOMRect[], paper: Element) => rows.some(({ left, top, width, height }) => [0.1, 0.5, 0.9].some(x => [0.25, 0.75].some(y => !paper.contains(seenAt(left + width * x, top + height * y) ?? null))));
  const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;

  const question = document.querySelector('.question-paper')!;
  // What only a screen reader needs has left its place.
  const isPrinted = (words: Element) => words.checkVisibility({ visibilityProperty: true }) && getComputedStyle(words).position !== 'absolute';
  if ([...question.querySelectorAll('h2, .question-back, .question-rank, .question-state')].filter(isPrinted).some(words => isCovered(rowsOf(words), question))) found.push('the question is covered or off the screen');

  const slots = [...document.querySelectorAll<HTMLElement>('.slot')];
  if (!slots.length || slots.some(slot => !slot.dataset.card)) return ['the slots are not full'];
  for (const slot of slots) {
    const title = slot.querySelector('.card-title')!, paper = slot.querySelector('.card-paper')!.getBoundingClientRect(), rows = rowsOf(title);
    const tell = (what: string) => found.push(`${slot.dataset.card} ${what}`);
    if (title.scrollHeight - title.clientHeight > rows[0].height / 2 || title.scrollWidth - title.clientWidth > 2) tell('does not fit its box');
    if (rows.some(row => row.bottom > paper.bottom || row.left < paper.left || row.right > paper.right)) tell('hangs out of its paper');
    if (isCovered(rows, slot)) tell('is covered or off the screen');
    if ([...document.querySelectorAll('.slot-pin, .card-stamp')].some(lying => rows.some(row => overlap(row, lying.getBoundingClientRect())))) tell('has something lying on it');
  }
  return found;
}

/** What is wrong with the seal below the explanations once one of them is ticked. */
async function afterTick(page: Page): Promise<string[]> {
  await page.locator('.explanations .option').first().tap();
  const hidden = await whyHidden(page, '.explanations-seal');
  return hidden ? [`the seal is ${hidden}`] : [];
}

const room = await RemoteRoom.open(slot, miniCase.id), steps = route(miniCase);
await room.play(...steps.slice(0, steps.findLastIndex(({ stage }) => isInvestigating(stage))).map(({ action }) => action));
fs.rmSync(PICTURES, { recursive: true, force: true });
fs.mkdirSync(PICTURES, { recursive: true });

let looks = 0, problems = 0;
const report = (problem: string) => {
  problems += 1;
  console.log(problem);
};
await eachBrowser(values.engines.split(','), async (browser, engine) => {
  const { page, problems: errors, close } = await open(browser, 'ipad-h', { state: room.session(), isRouted: true });
  let view: CaseView | undefined, scene: Scene = { phase: 'ready', hand: HANDS[0] };
  await page.route('**/api/room/*/state', async answer => {
    view = await (await answer.fetch()).json() as CaseView;
    await answer.fulfill({ json: stretch(view, scene) });
  });
  await page.goto(room.url, { waitUntil: 'load', timeout: 90_000 });
  await settle(page);
  if (!view) throw new Error('the page has not asked for its room');
  const { roomId, deductions: [{ id }] } = view;
  for (scene of phases.flatMap(phase => HANDS.map(hand => ({ phase, hand })))) {
    // Which cards are in the slots is a note that the player's own device keeps: components/case/board/notes.ts
    const cards = cardsOf(view, scene.hand), notes = { [id]: { placed: cards, tried: scene.phase === 'tried' ? [{ cards, hits: 1 }] : [] } };
    await page.evaluate(([key, value, hash]) => {
      localStorage.setItem(key, value);
      location.hash = hash;
    }, [`mm:board:${roomId}`, JSON.stringify(notes), `s=board&id=${id}`]);
    await page.reload({ waitUntil: 'load', timeout: 90_000 });
    await settle(page);
    // The tray is highest with the names of the speakers above their statements.
    if (scene.phase === 'tried') await page.locator('.tray-filter', { hasText: '证词' }).tap();
    for (const size of sizes) {
      await resize(page, size);
      // Upright on a phone the tick at the size before has scrolled the whole page.
      await page.locator('.question').evaluate(question => { question.scrollTop = 0; });
      await settle(page, 350);
      looks += 1;
      const found = await page.evaluate(unreadable);
      if (scene.phase === 'explain' && !found.length) found.push(...await afterTick(page));
      if (!found.length) continue;
      const name = `${scene.phase}-${scene.hand.map(kind => kind[0]).join('')}-${size}-${engine}`;
      report(`${name}: ${found.join(', ')}`);
      await page.screenshot({ path: path.join(PICTURES, `${name}.png`) });
    }
  }
  for (const error of new Set(errors)) report(`${engine}: ${error}`);
  await close();
});

console.log(`${looks} boards looked at, ${problems} problems`);
process.exit(problems ? 1 : 0);
