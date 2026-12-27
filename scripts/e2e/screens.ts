import type { Page } from 'playwright-core';

import { shapeOf } from '../../components/kit/layout.ts';
import { SIZES } from '../dev/browser.mjs';

/** Width, height, and what is taken away at the top, right, bottom and left. */
type Screen = [width: number, height: number, insets?: [number, number, number, number]];

/** What a page has to fit on: the sizes of the design and some that are harder. */
export const SCREENS: Record<string, Screen> = {
  ...Object.fromEntries(Object.entries(SIZES).map(([name, [width, height]]): [string, Screen] => [name, [width, height]])),
  // an iPad held upright, with every bar that Safari has
  'ipad-tab-v': [768, 950],
  // an iPhone with its notch and home bar: the game on its home screen, and held sideways in Safari
  'notch-v': [390, 844, [47, 0, 34, 0]],
  'notch-h': [844, 340, [0, 47, 21, 47]],
};

/** Gives the page that is open another screen, and waits until it has noticed: on a busy machine that takes a while. */
export async function resize(page: Page, name: string): Promise<void> {
  const [width, height, [top, right, bottom, left] = [0, 0, 0, 0]] = SCREENS[name];
  await page.setViewportSize({ width, height });
  await page.evaluate(insets => { for (const [side, px] of Object.entries(insets)) document.documentElement.style.setProperty(`--safe-${side}`, `${px}px`); }, { t: top, r: right, b: bottom, l: left });
  await page.waitForFunction(shape => {
    const stage = document.querySelector<HTMLElement>('.stage')?.dataset;
    return innerWidth === shape.width && innerHeight === shape.height && stage?.layout === shape.layout && stage.size === shape.size;
  }, { width, height, ...shapeOf(width, height) }, { timeout: 60_000 });
}
