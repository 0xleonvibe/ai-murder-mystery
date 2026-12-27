// lib/client/device.ts: a long press belongs to the game, except where the player is told to hold something.
// Run: node --experimental-strip-types tests/client-device.test.ts

import { page } from './client-browser.ts';

import { check, finish } from './support/check.ts';

/** As much of an element as the menu asks about. */
class FakeElement extends EventTarget {
  isContentEditable = false;
  names: string[];
  constructor(...names: string[]) { super(); this.names = names; }
  matches(selector: string): boolean { return selector.split(', ').some(name => this.names.includes(name)); }
  closest(selector: string): FakeElement | null { return this.matches(selector) ? this : null; }
}
Object.assign(globalThis, { Element: FakeElement, HTMLElement: FakeElement });
const { blockTouchMenu } = await import('../lib/client/device.ts');

/** Whether the system's own menu comes up. */
function menuOn(target: FakeElement, pointerType = 'touch'): boolean {
  const press = new Event('contextmenu', { cancelable: true });
  Object.defineProperties(press, { target: { value: target }, pointerType: { value: pointerType } });
  page.dispatchEvent(press);
  return !press.defaultPrevented;
}

const stop = blockTouchMenu();
check('holding a card of the game brings up no menu', !menuOn(new FakeElement('button')));
check('holding the keepsake does, or nobody on Android could save it', menuOn(new FakeElement('img', '[data-savable]')));
check('a field keeps the menu for pasting', menuOn(new FakeElement('input')));
check('and a mouse keeps its right button', menuOn(new FakeElement('button'), 'mouse'));
stop();
check('nothing is blocked once the game is gone', menuOn(new FakeElement('button')));

finish();
