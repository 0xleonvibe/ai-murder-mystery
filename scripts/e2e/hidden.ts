import type { Page } from 'playwright-core';

/** Runs in the page. An element may lie at an angle, so its corners are no measure. */
function hiddenBy(selector: string): string | undefined {
  const element = document.querySelector(selector);
  if (!element) return 'missing';
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
  const taken = (side: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--safe-${side}`)) || 0;
  if (left < taken('l') || top < taken('t') || right > innerWidth - taken('r') || bottom > innerHeight - taken('b')) return `off the screen: ${[left, top, right, bottom].map(Math.round).join()}`;
  const isCovered = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.2], [0.5, 0.8]].some(([x, y]) => !element.contains(document.elementFromPoint(left + width * x, top + height * y)));
  return isCovered ? 'covered' : undefined;
}

const FRAMES = 3;
/** Some frames later. A busy machine may draw only one in a second, so time does not tell how far a page has got. */
export const nextFrames = (page: Page): Promise<void> => page.evaluate(count => new Promise(resolve => {
  const wait = (left: number) => { if (left) requestAnimationFrame(() => wait(left - 1)); else resolve(); };
  wait(count);
}), FRAMES);

/** Whatever moves has arrived after so many looks, with some frames between them. */
const LOOKS = 24;

/** Why a player cannot see an element as a whole. undefined: they can, as soon as the page has come to rest. */
export async function whyHidden(page: Page, selector: string): Promise<string | undefined> {
  for (let looks = 1; ; looks += 1) {
    const why = await page.evaluate(hiddenBy, selector);
    if (!why || looks === LOOKS) return why;
    await nextFrames(page);
  }
}

/** Taps the middle of something that has come to rest, without scrolling to it first as Playwright would. */
export async function tapInPlace(page: Page, selector: string): Promise<void> {
  const element = page.locator(selector).first();
  let place = (await element.boundingBox())!;
  for (let looks = 1; looks < LOOKS; looks += 1) {
    await nextFrames(page);
    const { x, y } = place;
    place = (await element.boundingBox())!;
    if (place.x === x && place.y === y) break;
  }
  await page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2);
}
